"""Regressao: anyErrors era uma flag global que nunca resetava entre lotes.

processor.py importa opencv/tesseract/LLM no topo do modulo. O teste so exercita
o dicionario de status, entao as dependencias do pipeline sao stubadas na
fronteira do proprio processor -- nada de terceiros precisa estar instalado.
"""
import sys
import tempfile
import time
import types


def _stub(nome, **atributos):
    modulo = types.ModuleType(nome)
    modulo.__dict__.update(atributos)
    sys.modules[nome] = modulo
    return modulo


# ponytail: stub das 5 dependencias diretas de processor.py. Se processor.py
# ganhar imports novos, esta lista precisa acompanhar.
_stub('dtos.local_card_dto', LocalCard=object)
_stub('image_tools', ocr_processor=types.SimpleNamespace(process_image=lambda p: (None, None, None)))
_stub('image_tools.ocr_processor', process_image=lambda p: (None, None, None))
_stub('services.tcg_api_client', get_card_by_code=lambda code: None)
_stub('repositories.cards_repository', card_exists=lambda code: False, get_card_data_by_code=lambda code: None)
_stub('config', PROCESS_WORKERS=1)

import processor


def test_reset_por_lote():
    # simula estado sujo deixado por um lote anterior
    processor.processing_status.update({"anyErrors": True, "errorCount": 3})

    with tempfile.TemporaryDirectory() as pasta_vazia:
        processor.start_processing(pasta_vazia)
        time.sleep(0.5)  # start_processing roda numa thread

    status = processor.get_status()
    assert status["anyErrors"] is False, "anyErrors vazou do lote anterior"
    assert status["errorCount"] == 0, "errorCount vazou do lote anterior"


def test_registrar_erro_acumula():
    processor.processing_status.update({"anyErrors": False, "errorCount": 0})

    processor._registrar_erro()
    processor._registrar_erro()

    status = processor.get_status()
    assert status["anyErrors"] is True
    assert status["errorCount"] == 2


def test_upload_novo_nao_reprocessa_fila():
    """Regressao: 2 cartas pendentes + upload de 2 novas devia dar 4, nao 6."""
    import json
    import os

    class Card:
        def __init__(self, caminho):
            self.local_imagem = caminho

    original = processor._processar_um_arquivo
    cwd = os.getcwd()
    processor._processar_um_arquivo = Card
    try:
        with tempfile.TemporaryDirectory() as pasta:
            os.chdir(pasta)  # processed_cards.json e relativo ao cwd
            for lote in (["a.jpg", "b.jpg"], ["c.jpg", "d.jpg"]):
                for nome in lote:
                    open(os.path.join(pasta, nome), "w").close()  # a.jpg/b.jpg seguem na pasta
                processor.start_processing(pasta, lote)
                time.sleep(0.5)
            with open("processed_cards.json", encoding="utf-8") as f:
                imagens = [c["local_imagem"] for c in json.load(f)]
            os.chdir(cwd)
    finally:
        os.chdir(cwd)
        processor._processar_um_arquivo = original

    assert len(imagens) == 4 and len(set(imagens)) == 4, imagens


if __name__ == "__main__":
    test_reset_por_lote()
    test_registrar_erro_acumula()
    test_upload_novo_nao_reprocessa_fila()
    print("ok")
