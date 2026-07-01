# Chatbot inteligente (basado en reglas) – Proyecto de grado (Python)

Este proyecto implementa un **chatbot en Python basado en reglas** para atender **consultas frecuentes** (FAQ) de forma automática.
Está diseñado para ser **simple, demostrable y fácil de documentar**, alineado con el tema:

> **DESARROLLO DE UN SISTEMA DE CHATBOT INTELIGENTE PARA LA ATENCIÓN AUTOMATIZADA DE CONSULTAS FRECUENTES UTILIZANDO PYTHON**

## ¿Qué hace?
- Presenta un **menú** de opciones al usuario (CLI / consola).
- Responde preguntas con base en una **base de conocimiento precargada** (`data/faq.json`).
- Incluye un modo de **pregunta libre** con búsqueda por similitud (matching) para encontrar la mejor respuesta.
- Guarda un **log** de la conversación (`chatbot_log.txt`) para evidencias y pruebas.

## Requisitos
- Python 3.8+ (recomendado 3.10+)
- **Sin dependencias** externas (solo librería estándar)

## Ejecutar
En la carpeta del proyecto:

```bash
python -m src.menu_app
```

## Pruebas
```bash
python -m unittest -v
```

## Editar las preguntas (FAQ)
Modifica `data/faq.json` y agrega objetos con:
- `id`
- `questions` (lista de variaciones)
- `answer`

Ejemplo:
```json
{
  "id": "horario",
  "questions": ["¿Cuál es el horario?", "Horario de atención"],
  "answer": "Atendemos de lunes a viernes de 08:00 a 17:00."
}
```

---

## Frontend Web – Compu Innovación (listo para producción)

Se agregó una carpeta **/web** con una página moderna (HTML/CSS/JS) y un chatbot FAQ que lee la base de conocimiento desde **/data/faq.json**.

### Cómo levantarlo en local (recomendado)
1. Abre una terminal en la carpeta raíz del proyecto (donde están `data/`, `src/`, `web/`).
2. Ejecuta:

```bash
python -m http.server 8000
```

3. Abre en tu navegador:

- `http://localhost:8000/web/`

> Nota: abrir `web/index.html` con doble clic (modo `file://`) puede bloquear la lectura del JSON por políticas del navegador.

### Imágenes
La carpeta `web/images/` está vacía (solo tiene `README.txt`) con los nombres exactos de imágenes a subir.

### Datos reales del negocio
- Negocio: **Compu Innovación**
- WhatsApp/Teléfono: **+593 992309063**
- Catálogo WhatsApp: **https://wa.me/c/593992309063**
- Correo: **javierqu74@gmail.com**
- Dirección: **Quito – Pusuquí Chico Alto, Juan de Velazco y Pedro Porras**
- Horario: **lunes a sábado 08:00–18:00** (domingo no atendemos)
- Servicio técnico: **bajo cita** y **servicio a domicilio disponible**
