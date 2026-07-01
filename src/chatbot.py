# =============================================================================
# chatbot.py — Módulo principal del chatbot basado en reglas
# Autor: Quintero Carrero Javier Antonio
# Proyecto: Sistema de chatbot inteligente para Compu Innovación
# Tecnología: Python 3.8+, librerías estándar únicamente (difflib, unicodedata)
#
# Descripción:
#   Implementa un chatbot de atención al cliente basado en reglas (FAQ).
#   Utiliza dos estrategias de coincidencia en orden de prioridad:
#     1. Búsqueda exacta: compara el texto normalizado del usuario contra
#        un índice preconstruido de todas las preguntas del FAQ.
#     2. Búsqueda por similitud: usa SequenceMatcher (difflib) para encontrar
#        la pregunta más parecida cuando no hay coincidencia exacta.
#   Si ninguna coincidencia supera el umbral configurado, devuelve una
#   respuesta por defecto que orienta al usuario.
# =============================================================================

from __future__ import annotations

import json
import os
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Dict, List, Any, Optional, Tuple


def normalize(text: str) -> str:
    """
    Normaliza el texto para comparación: convierte a minúsculas, elimina
    tildes y diacríticos (mediante descomposición NFKD), y reemplaza
    caracteres no alfanuméricos con espacios.

    Ejemplo:
        normalize("¿Cuál es su Horário?") → "cual es su horario"

    Args:
        text: Cadena de texto a normalizar. Acepta None (devuelve "").

    Returns:
        Cadena normalizada sin tildes, en minúsculas y sin puntuación.
    """
    if text is None:
        return ""
    text = text.strip().lower()
    # Descomposición NFKD: separa cada letra de sus marcas diacríticas (tildes)
    text = unicodedata.normalize("NFKD", text)
    # Eliminar las marcas diacríticas (caracteres "combining")
    text = "".join(c for c in text if not unicodedata.combining(c))
    # Reemplazar cualquier carácter que no sea letra, número o espacio con espacio
    cleaned = []
    for ch in text:
        cleaned.append(ch if (ch.isalnum() or ch.isspace()) else " ")
    text = "".join(cleaned)
    # Colapsar múltiples espacios consecutivos en uno solo
    return " ".join(text.split())


@dataclass
class FAQItem:
    """
    Representa un ítem de la base de conocimiento (FAQ).

    Attributes:
        id:        Identificador único del ítem (ej: 'horario', 'contacto').
        questions: Lista de preguntas o frases que activan esta respuesta.
        answer:    Texto de la respuesta que el chatbot devolverá al usuario.
    """
    id: str
    questions: List[str]
    answer: str


class RuleBasedChatbot:
    """
    Chatbot basado en reglas (FAQ) con búsqueda por similitud como respaldo.

    Estrategia de respuesta (en orden de prioridad):
        1. Búsqueda exacta: si el texto normalizado del usuario coincide
           exactamente con alguna pregunta del índice, devuelve esa respuesta
           con score 1.0.
        2. Búsqueda por similitud: itera sobre todos los ítems y preguntas,
           calculando SequenceMatcher.ratio() entre el texto del usuario y
           cada pregunta normalizada. Si el mejor score supera el umbral
           (similarity_threshold), devuelve la respuesta correspondiente.
        3. Respuesta por defecto: si ninguna coincidencia supera el umbral,
           devuelve un mensaje genérico que guía al usuario.

    Attributes:
        faq_path (str):              Ruta al archivo JSON con la base de conocimiento.
        similarity_threshold (float): Umbral mínimo de similitud para aceptar
                                      una coincidencia aproximada (0.0–1.0).
        items (List[FAQItem]):        Lista de todos los ítems cargados del JSON.
        index (Dict[str, FAQItem]):   Índice de búsqueda exacta: texto normalizado
                                      de la pregunta → FAQItem correspondiente.
    """

    def __init__(self, faq_path: str, similarity_threshold: float = 0.72):
        """
        Inicializa el chatbot y carga la base de conocimiento desde el archivo JSON.

        Args:
            faq_path:             Ruta absoluta o relativa al archivo faq.json.
            similarity_threshold: Umbral mínimo de similitud para coincidencias
                                  aproximadas. Default: 0.72 (72%).

        Raises:
            FileNotFoundError: Si el archivo faq_path no existe.
            json.JSONDecodeError: Si el archivo no es un JSON válido.
        """
        self.faq_path = faq_path
        self.similarity_threshold = similarity_threshold
        self.items: List[FAQItem] = []
        self.index: Dict[str, FAQItem] = {}
        self._load()

    def _load(self) -> None:
        """
        Carga y parsea el archivo JSON de la base de conocimiento.
        Construye el índice de búsqueda exacta (texto normalizado → FAQItem).
        Llamado automáticamente en __init__ y al ejecutar reload().
        """
        if not os.path.exists(self.faq_path):
            raise FileNotFoundError(f"No existe el archivo FAQ: {self.faq_path}")

        # Leer el archivo JSON con codificación UTF-8 para soportar tildes y ñ
        with open(self.faq_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        parsed: List[FAQItem] = []
        idx: Dict[str, FAQItem] = {}

        # Construir la lista de ítems y el índice de búsqueda exacta
        for obj in data.get("items", []):
            item = FAQItem(
                id=str(obj.get("id", "")),
                questions=[str(q) for q in obj.get("questions", [])],
                answer=str(obj.get("answer", "")),
            )
            parsed.append(item)
            # Agregar cada pregunta normalizada al índice para búsqueda O(1)
            for q in item.questions:
                idx[normalize(q)] = item

        self.items = parsed
        self.index = idx

    def reload(self) -> None:
        """
        Recarga la base de conocimiento desde el archivo JSON sin reiniciar el bot.
        Útil para actualizar las respuestas sin detener el servicio.
        """
        self._load()

    def list_topics(self) -> List[Tuple[str, str]]:
        """
        Devuelve la lista de temas disponibles en el FAQ.
        Cada elemento es una tupla (id, pregunta_ejemplo).

        Returns:
            Lista de tuplas (id_del_tema, primera_pregunta_de_ejemplo).
        """
        topics = []
        for item in self.items:
            # Usar la primera pregunta como ejemplo representativo del tema
            example = item.questions[0] if item.questions else item.id
            topics.append((item.id, example))
        return topics

    def answer(self, user_text: str) -> Dict[str, Any]:
        """
        Procesa el texto del usuario y devuelve la respuesta más adecuada.

        Proceso interno:
            1. Normaliza el texto del usuario.
            2. Busca coincidencia exacta en el índice (O(1)).
            3. Si no hay coincidencia exacta, calcula similitud con todas
               las preguntas del FAQ usando SequenceMatcher.
            4. Devuelve la respuesta si el mejor score >= similarity_threshold.
            5. Si no, devuelve la respuesta por defecto.

        Args:
            user_text: Texto ingresado por el usuario (sin procesar).

        Returns:
            Diccionario con las claves:
                - 'text' (str):             Texto de la respuesta para el usuario.
                - 'matched' (str|None):     ID del ítem que coincidió, o None.
                - 'score' (float):          Puntuación de similitud (0.0–1.0).
                - 'matched_question' (str): Pregunta del FAQ que coincidió
                                           (solo en coincidencia por similitud).
        """
        # Paso 1: normalizar el texto del usuario para comparación uniforme
        user_norm = normalize(user_text)

        # Paso 2: búsqueda exacta en el índice preconstruido (O(1))
        if user_norm in self.index:
            item = self.index[user_norm]
            return {"text": item.answer, "matched": item.id, "score": 1.0}

        # Paso 3: búsqueda por similitud con SequenceMatcher (O(n * m))
        best_item: Optional[FAQItem] = None
        best_score = 0.0
        best_q = ""

        for item in self.items:
            for q in item.questions:
                # Calcular la similitud entre el texto del usuario y la pregunta normalizada
                score = SequenceMatcher(None, user_norm, normalize(q)).ratio()
                if score > best_score:
                    best_score = score
                    best_item = item
                    best_q = q

        # Paso 4: devolver la respuesta si supera el umbral de similitud
        if best_item and best_score >= self.similarity_threshold:
            return {
                "text": best_item.answer,
                "matched": best_item.id,
                "score": float(best_score),
                "matched_question": best_q,  # Pregunta del FAQ que activó la respuesta
            }

        # Paso 5: respuesta por defecto cuando ninguna coincidencia es suficiente
        return {
            "text": (
                "Para darte una respuesta correcta, necesito confirmar esta información. ✅\n\n"
                "¿Tu consulta es sobre 🛒 ventas/productos, 🛠️ soporte técnico, 📅 agendar cita o 📍 ubicación/horarios? "
                "Si prefieres, escribe “hablar con un asesor” y te comparto el contacto."
            ),
            "matched": None,        # Indica que no se encontró coincidencia
            "score": float(best_score),
        }
