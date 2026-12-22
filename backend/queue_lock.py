import threading

# Protege o read-modify-write de processed_cards.json (processor + review_service).
# ponytail: lock de processo unico; com varios workers/processos precisaria de file lock.
json_lock = threading.Lock()
