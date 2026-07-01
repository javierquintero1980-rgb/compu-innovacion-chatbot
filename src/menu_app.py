# =============================================================================
# menu_app.py — Interfaz de línea de comandos (CLI) del chatbot
# Autor: Quintero Carrero Javier Antonio
# Proyecto: Sistema de chatbot inteligente para Compu Innovación
#
# Descripción:
#   Punto de entrada para ejecutar el chatbot en modo consola (terminal).
#   Permite interactuar con la base de conocimiento FAQ mediante texto libre,
#   seleccionar temas por número y recargar el FAQ sin reiniciar el programa.
#   Registra todas las interacciones en un archivo de log con marca de tiempo.
#
# Uso:
#   python -m src.menu_app
#
# Comandos disponibles durante la sesión:
#   menu   → muestra la lista de temas disponibles numerados
#   reload → recarga el archivo faq.json sin detener el chatbot
#   salir  → termina la sesión y guarda el log
#   <número> → selecciona un tema del menú por su posición
#   <texto>  → consulta libre, procesada por RuleBasedChatbot.answer()
# =============================================================================

from __future__ import annotations

import os
from datetime import datetime

from .chatbot import RuleBasedChatbot

# Rutas de archivos calculadas de forma relativa al directorio del proyecto
PROJECT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAQ_PATH    = os.path.join(PROJECT_DIR, "data", "faq.json")     # Base de conocimiento
LOG_PATH    = os.path.join(PROJECT_DIR, "chatbot_log.txt")      # Registro de conversaciones


def log_line(role: str, text: str) -> None:
    """
    Registra una línea en el archivo de log con marca de tiempo.
    Cada línea sigue el formato: [YYYY-MM-DD HH:MM:SS] role: texto

    Args:
        role: Quién envió el mensaje ('user' o 'bot').
        text: Contenido del mensaje a registrar.
    """
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(f"[{ts}] {role}: {text}\n")


def print_header() -> None:
    """Imprime el encabezado del chatbot al iniciar la sesión CLI."""
    print("=" * 60)
    print("CHATBOT (REGLAS) - ATENCIÓN AUTOMATIZADA DE CONSULTAS FRECUENTES")
    print("=" * 60)


def show_menu(bot: RuleBasedChatbot) -> None:
    """
    Muestra la lista numerada de temas disponibles en el FAQ.
    El usuario puede escribir un número para seleccionar un tema directamente,
    o escribir su consulta en texto libre.

    Args:
        bot: Instancia de RuleBasedChatbot con el FAQ cargado.
    """
    topics = bot.list_topics()
    print("\nOpciones disponibles:")
    for i, (tid, example) in enumerate(topics, start=1):
        print(f"  {i}. {tid}  (ej: {example})")
    print("  0. Volver\n")


def main() -> None:
    """
    Bucle principal de la interfaz CLI del chatbot.
    Inicializa el bot, muestra el encabezado y procesa las entradas del usuario
    en un ciclo continuo hasta que el usuario escriba 'salir'.

    Flujo de procesamiento de cada entrada:
        1. Leer el texto del usuario desde stdin.
        2. Verificar si es un comando especial (salir, menu, reload).
        3. Si es un número, resolver como selección del menú de temas.
        4. Si es texto libre, pasar a RuleBasedChatbot.answer() para obtener respuesta.
        5. Imprimir la respuesta y registrar ambas líneas en el log.
    """
    # Inicializar el chatbot cargando la base de conocimiento desde faq.json
    bot = RuleBasedChatbot(FAQ_PATH)

    print_header()
    print("Comandos: 'menu' | 'reload' | 'salir'\n")

    while True:
        # Leer entrada del usuario y eliminar espacios en blanco al inicio/final
        user = input("Tú: ").strip()
        if not user:
            continue  # Ignorar entradas vacías

        # ── Comando: salir ──
        # Termina la sesión, registra el cierre en el log y sale del bucle
        if user.lower() in ("salir", "exit", "quit"):
            reply = "¡Hasta luego!"
            print(f"Chatbot: {reply}")
            log_line("user", user)
            log_line("bot", reply)
            break

        # ── Comando: menu ──
        # Muestra la lista numerada de temas sin procesar como consulta
        if user.lower() == "menu":
            show_menu(bot)
            continue

        # ── Comando: reload ──
        # Recarga el archivo faq.json en caliente, sin reiniciar el programa.
        # Útil cuando se actualiza la base de conocimiento durante una sesión.
        if user.lower() == "reload":
            bot.reload()
            print("Chatbot: Base de conocimiento recargada ✅\n")
            continue

        # ── Selección por número (opción del menú) ──
        # Si escribe un número, lo tomamos como índice de la lista de temas
        if user.isdigit():
            idx = int(user)
            topics = bot.list_topics()
            if idx == 0:
                continue  # 0 = volver, sin acción
            if 1 <= idx <= len(topics):
                # Obtener la primera pregunta del tema seleccionado como ejemplo
                _, example = topics[idx - 1]
                result = bot.answer(example)
            else:
                print("Chatbot: Opción inválida. Escribe 'menu' para ver opciones.\n")
                continue
        else:
            # ── Consulta libre ──
            # El texto es procesado por el motor de reglas y similitud
            result = bot.answer(user)

        # Mostrar la respuesta generada por el chatbot
        reply = result["text"]
        print(f"Chatbot: {reply}\n")

        # Registrar la interacción en el archivo de log con marca de tiempo
        log_line("user", user)
        log_line("bot", reply)


if __name__ == "__main__":
    main()
