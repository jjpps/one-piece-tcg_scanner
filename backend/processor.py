import threading
import os
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from dtos.local_card_dto import LocalCard
from image_tools import ocr_processor
from services.tcg_api_client import get_card_by_code
from repositories.cards_repository import card_exists, get_card_data_by_code
from config import PROCESS_WORKERS
from queue_lock import json_lock
import json
ERROR_IMAGES_FOLDER = 'images_with_errors'


def _descartar_recorte(cropped_path):
    """Remove o recorte gerado para uma carta que não vai para a tela de review."""
    if cropped_path and Path(cropped_path).exists():
        Path(cropped_path).unlink()


def _mover_para_erro(file_path):
    file_ext = os.path.splitext(file_path)[1]
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    os.rename(file_path, os.path.join(ERROR_IMAGES_FOLDER, unique_filename))


processing_status = {
    "total": 0,
    "current": 0,
    "processing": False,
    "anyErrors": False,
    "errorCount": 0,
}

status_lock = threading.Lock()


def get_status():
    with status_lock:
        return processing_status.copy()


def _registrar_erro():
    with status_lock:
        processing_status["errorCount"] += 1
        processing_status["anyErrors"] = True



def _processar_um_arquivo(file_path):
    """Roda o pipeline de detecção pra um arquivo e devolve o LocalCard (ou None em erro)."""
    code, ocr_text, cropped_path = ocr_processor.process_image(file_path)

    if code:
        if card_exists(code):
            card_data = get_card_data_by_code(code)
            return LocalCard(file_path, card_data['image_url'], card_data['card_name'], code, True, cropped_path or "")
        card = get_card_by_code(code)
        if card:
            return LocalCard(file_path, card.card_image, card.card_name, code, False, cropped_path or "")
        _descartar_recorte(cropped_path)
        _mover_para_erro(file_path)
        _registrar_erro()
        return None

    _descartar_recorte(cropped_path)
    _mover_para_erro(file_path)
    _registrar_erro()
    return None


def start_processing(folder_path, filenames=None):
    """Processa `filenames` dentro de folder_path; sem filenames, a pasta toda.

    O /upload passa so os arquivos novos: as imagens que ja estao na fila de
    revisao continuam em folder_path e nao podem ser reprocessadas.
    """

    def worker():
        allowed_extensions = ('.png', '.jpg', '.jpeg')
        candidatos = os.listdir(folder_path) if filenames is None else filenames
        files = [
            os.path.join(folder_path, f)
            for f in candidatos
            if f.lower().endswith(allowed_extensions)
        ]

        if not files:
            with status_lock:
                processing_status["total"] = 0
                processing_status["current"] = 0
                processing_status["processing"] = False
                processing_status["anyErrors"] = False
                processing_status["errorCount"] = 0
            return

        with status_lock:
            processing_status["total"] = len(files)
            processing_status["current"] = 0
            processing_status["processing"] = True
            processing_status["anyErrors"] = False
            processing_status["errorCount"] = 0
        localCards = []
        with ThreadPoolExecutor(max_workers=PROCESS_WORKERS) as executor:
            futures = [executor.submit(_processar_um_arquivo, fp) for fp in files]
            for index, future in enumerate(as_completed(futures), start=1):
                resultado = future.result()
                if resultado:
                    localCards.append(resultado)
                with status_lock:
                    processing_status["current"] = index
        new_data = [card.__dict__ for card in localCards]
        with json_lock:
            existing_data = []
            if os.path.exists('processed_cards.json'):
                with open('processed_cards.json', 'r', encoding='utf-8') as f:
                    existing_data = json.load(f)
            string_json = json.dumps(existing_data + new_data, ensure_ascii=False)
            with open('processed_cards.json', 'w', encoding='utf-8') as f:
                f.write(string_json)

        with status_lock:
            processing_status["processing"] = False

    thread = threading.Thread(target=worker)
    thread.start()
