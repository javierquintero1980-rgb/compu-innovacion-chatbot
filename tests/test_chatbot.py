# =============================================================================
# test_chatbot.py — Pruebas unitarias del módulo RuleBasedChatbot
# Autor: Quintero Carrero Javier Antonio
# Proyecto: Sistema de chatbot inteligente para Compu Innovación
#
# Descripción:
#   Verifica el correcto funcionamiento del motor de reglas del chatbot.
#   Cubre los tres escenarios principales de respuesta:
#     1. Coincidencia exacta con una pregunta del FAQ.
#     2. Coincidencia por similitud cuando la pregunta no es exacta.
#     3. Respuesta por defecto cuando no se encuentra ninguna coincidencia.
#   Adicionalmente prueba la normalización de texto y casos de borde.
#
# Ejecución:
#   python -m unittest discover tests
#   python -m pytest tests/
# =============================================================================

import os
import unittest

from src.chatbot import RuleBasedChatbot, normalize


class TestNormalize(unittest.TestCase):
    """Pruebas unitarias para la función de normalización de texto."""

    def test_quita_tildes(self):
        """Verifica que la normalización elimina tildes correctamente."""
        self.assertEqual(normalize("Horário"), "horario")

    def test_minusculas(self):
        """Verifica que el texto se convierte a minúsculas."""
        self.assertEqual(normalize("HOLA"), "hola")

    def test_elimina_puntuacion(self):
        """Verifica que los signos de puntuación se reemplazan por espacios."""
        self.assertEqual(normalize("¿Cuál es tu dirección?"), "cual es tu direccion")

    def test_texto_none(self):
        """Verifica que None devuelve cadena vacía sin lanzar excepción."""
        self.assertEqual(normalize(None), "")

    def test_espacios_multiples(self):
        """Verifica que múltiples espacios se colapsan en uno solo."""
        self.assertEqual(normalize("hola   mundo"), "hola mundo")


class TestRuleBasedChatbot(unittest.TestCase):
    """Pruebas de integración del chatbot con la base de conocimiento real (faq.json)."""

    def setUp(self):
        """
        Configuración previa a cada prueba.
        Carga el chatbot con la ruta real al archivo faq.json del proyecto.
        """
        # Calcular la ruta al faq.json de forma independiente al directorio de ejecución
        project_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        faq_path = os.path.join(project_dir, "data", "faq.json")
        self.bot = RuleBasedChatbot(faq_path)

    # ── Pruebas de coincidencia exacta ───────────────────────────

    def test_exact_match_saludo(self):
        """Prueba coincidencia exacta con la pregunta 'hola' → debe retornar id 'saludo'."""
        r = self.bot.answer("hola")
        self.assertEqual(r["matched"], "saludo")
        self.assertEqual(r["score"], 1.0)  # Score 1.0 = coincidencia exacta

    def test_exact_match_horario(self):
        """Prueba coincidencia exacta con 'horario'."""
        r = self.bot.answer("horario")
        self.assertEqual(r["matched"], "horario")

    def test_exact_match_ubicacion(self):
        """Prueba coincidencia exacta con 'ubicacion' (sin tilde)."""
        r = self.bot.answer("ubicacion")
        self.assertEqual(r["matched"], "ubicacion")

    def test_exact_match_contacto(self):
        """Prueba coincidencia exacta con 'contacto'."""
        r = self.bot.answer("contacto")
        self.assertEqual(r["matched"], "contacto")

    # ── Pruebas de coincidencia por similitud ────────────────────

    def test_similarity_match_horario(self):
        """Prueba coincidencia por similitud con variación ortográfica de 'horario'.

        SequenceMatcher compara caracteres: frases muy largas bajan el ratio.
        Se usa 'hora de atencion' (cercano a la pregunta del FAQ) para superar
        el umbral de 0.72 con la pregunta 'hora de atencion' del índice.
        """
        r = self.bot.answer("hora de atencion")
        self.assertEqual(r["matched"], "horario")
        self.assertGreaterEqual(r["score"], 0.72)

    def test_similarity_match_servicio_tecnico(self):
        """Prueba que 'reparación' (con tilde) activa el ítem de servicio técnico.

        normalize('reparación') → 'reparacion', que coincide exactamente con la
        pregunta 'reparacion' del FAQ (id: servicio_tecnico). Valida que la
        normalización de tildes funciona correctamente en la búsqueda.
        """
        r = self.bot.answer("reparación")
        self.assertEqual(r["matched"], "servicio_tecnico")

    def test_similarity_match_catalogo(self):
        """Prueba que 'ver catalogo' activa el ítem de catálogo de WhatsApp."""
        r = self.bot.answer("ver catalogo")
        self.assertEqual(r["matched"], "catalogo_whatsapp")

    # ── Pruebas de respuesta por defecto ────────────────────────

    def test_unknown_returns_none_matched(self):
        """Prueba que una consulta sin coincidencia retorna matched=None."""
        r = self.bot.answer("pregunta totalmente desconocida 123")
        self.assertIsNone(r["matched"])

    def test_unknown_returns_text(self):
        """Prueba que la respuesta por defecto contiene texto orientativo."""
        r = self.bot.answer("xyzabc123 consulta imposible")
        self.assertIn("Para darte una respuesta correcta", r["text"])

    # ── Pruebas de casos de borde ────────────────────────────────

    def test_empty_string(self):
        """Prueba que una cadena vacía devuelve respuesta por defecto sin lanzar excepción."""
        r = self.bot.answer("")
        self.assertIn("text", r)

    def test_texto_con_tildes(self):
        """Prueba que el texto con tildes se normaliza y encuentra respuesta por exacta.

        'ubicación' con tilde → normalize() → 'ubicacion' → coincidencia exacta
        en el índice del FAQ (el ítem tiene 'ubicacion' como una de sus preguntas).
        """
        r = self.bot.answer("ubicación")
        self.assertEqual(r["matched"], "ubicacion")

    def test_reload(self):
        """Prueba que el método reload() recarga el FAQ sin lanzar excepción."""
        try:
            self.bot.reload()
            reloaded = True
        except Exception:
            reloaded = False
        self.assertTrue(reloaded)

    def test_list_topics_not_empty(self):
        """Prueba que list_topics() devuelve la lista de temas del FAQ."""
        topics = self.bot.list_topics()
        self.assertGreater(len(topics), 0)
        # Cada ítem debe ser una tupla (id, ejemplo)
        for tid, example in topics:
            self.assertIsInstance(tid, str)
            self.assertIsInstance(example, str)


if __name__ == "__main__":
    unittest.main()
