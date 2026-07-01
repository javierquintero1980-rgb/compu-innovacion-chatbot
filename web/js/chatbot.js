// ============================================================
// chatbot.js — Lógica del asistente virtual de Compu Innovación
// Autor: Quintero Carrero Javier Antonio
// Tecnología: JavaScript puro (ES6+), sin dependencias externas
// Base de conocimiento: ../data/faq.json (cargada dinámicamente)
// Flujos implementados: menú principal, citas técnicas, domicilio
// ============================================================

(() => {
  // Ruta al archivo JSON con las preguntas y respuestas frecuentes (FAQ)
  const DATA_URL = '../data/faq.json';

  // ── Referencias a elementos del DOM ──────────────────────────
  const chatFab      = document.getElementById('chatFab');       // Botón flotante para abrir/cerrar el chat
  const chatPanel    = document.getElementById('chatPanel');     // Panel principal del chatbot
  const chatMinimize = document.getElementById('chatMinimize'); // Botón para minimizar el panel
  const chatMenuBtn  = document.getElementById('chatMenuBtn');   // Botón para volver al menú principal (⌂)
  const chatClear    = document.getElementById('chatClear');     // Botón para limpiar la conversación (↺)
  const chatBody     = document.getElementById('chatBody');      // Área de visualización de mensajes
  const chatForm     = document.getElementById('chatForm');      // Formulario de envío de texto
  const chatInput    = document.getElementById('chatInput');     // Campo de entrada del usuario

  // Chips de acceso rápido definidos en el HTML (atributo data-q)
  const chips = document.querySelectorAll('.chip[data-q]');

  // ── Estado global de la conversación ─────────────────────────
  // Centraliza toda la información de sesión para controlar el flujo multi-paso
  const state = {
    faq: null,          // Objeto JSON cargado desde faq.json (preguntas y respuestas)
    loaded: false,      // true = el FAQ ya fue descargado y está en memoria
    needsMenu: true,    // true = mostrar el menú principal al abrir el chat
    flow: null,         // Flujo activo: 'service' (cita técnica), 'domicilio', null (libre)
    userName: null,     // Nombre del usuario recolectado en el flujo de cita o domicilio
    deviceType: null,   // Tipo de equipo: Laptop / PC / Impresora / Otro
    os: null,           // Sistema operativo (reservado para extensiones futuras)
    since: null,        // Tiempo del problema (reservado para extensiones futuras)
    problem: null,      // Descripción del problema del equipo
    sector: null,       // Sector o barrio del usuario (para servicio a domicilio)
    step: 0,            // Paso actual dentro del flujo activo (0 = inicio, 99 = completado)
    typingTimer: null,  // ID del timer que controla el retardo del indicador "escribiendo..."
  };

  // ── Utilidades de texto ───────────────────────────────────────

  /**
   * Normaliza el texto del usuario para comparación con el FAQ:
   * convierte a minúsculas, elimina tildes y caracteres especiales.
   * Ejemplo: "¿Cuál es el Horário?" → "cual es el horario"
   * @param {string} s - Texto a normalizar
   * @returns {string} Texto normalizado
   */
  const normalize = (s) => (s || '')
    .toLowerCase()
    .normalize('NFD')                       // Separa letras base de sus marcas diacríticas
    .replace(/[̀-ͯ]/g, '')        // Elimina las marcas diacríticas (tildes, etc.)
    .replace(/[^a-z0-9\s\+]/g, ' ')        // Reemplaza signos de puntuación con espacio
    .replace(/\s+/g, ' ')                   // Colapsa múltiples espacios en uno
    .trim();

  /**
   * Escapa caracteres HTML especiales para prevenir XSS (Cross-Site Scripting).
   * Siempre se aplica al texto del usuario antes de insertarlo en el DOM.
   * @param {string} text - Texto sin procesar del usuario
   * @returns {string} Texto seguro para insertar en innerHTML
   */
  const escapeHtml = (text) =>
    (text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  // ── Construcción de la UI del chat ───────────────────────────

  /**
   * Crea y agrega una burbuja de mensaje al área de conversación.
   * Aplica auto-scroll para mantener visible el último mensaje.
   * @param {string} text - Contenido HTML del mensaje
   * @param {string} who  - 'bot' para el asistente, 'me' para el usuario
   * @returns {HTMLElement} El elemento <div> creado
   */
  const addBubble = (text, who = 'bot') => {
    const div = document.createElement('div');
    div.className = `bubble bubble--${who}`;
    div.innerHTML = text;
    chatBody.appendChild(div);
    chatBody.scrollTop = chatBody.scrollHeight; // Scroll automático al último mensaje
    return div;
  };

  /**
   * Muestra el indicador animado de "escribiendo..." (tres puntos pulsantes).
   * Simula que el asistente está procesando la respuesta antes de mostrarla.
   */
  const addTyping = () => {
    removeTyping(); // Evitar duplicados si se llama varias veces seguidas
    const div = document.createElement('div');
    div.className = 'bubble bubble--bot';
    div.id = 'chatTyping';
    div.innerHTML = '<div class="chatbot__typing" aria-label="Escribiendo"><span></span><span></span><span></span></div>';
    chatBody.appendChild(div);
    chatBody.scrollTop = chatBody.scrollHeight;
  };

  /** Elimina el indicador de "escribiendo..." si existe en el DOM. */
  const removeTyping = () => {
    document.getElementById('chatTyping')?.remove();
  };

  /**
   * Muestra la respuesta del bot con un retardo de 260 ms.
   * El retardo simula tiempo de procesamiento y mejora la experiencia de usuario.
   * @param {string} html - Contenido HTML de la respuesta del asistente
   */
  const botReply = (html) => {
    addTyping();
    window.clearTimeout(state.typingTimer); // Cancelar timer anterior si existe
    state.typingTimer = window.setTimeout(() => {
      removeTyping();
      addBubble(html, 'bot');
    }, 260);
  };

  /** Elimina los botones de respuesta rápida (quick replies) del chat. */
  const removeQuickReplies = () => {
    chatBody.querySelector('.quickreplies')?.remove();
  };

  /**
   * Genera y agrega botones de respuesta rápida (chips) para guiar al usuario.
   * Al hacer clic, cada botón envía su payload como si el usuario lo hubiera escrito.
   * @param {Array<{label: string, payload: string}>} options - Opciones a mostrar
   */
  const addQuickReplies = (options) => {
    removeQuickReplies();
    if (!Array.isArray(options) || options.length === 0) return;

    const wrap = document.createElement('div');
    wrap.className = 'quickreplies';

    options.forEach(({ label, payload }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = label;
      btn.addEventListener('click', () => respond(payload || label));
      wrap.appendChild(btn);
    });

    chatBody.appendChild(wrap);
    chatBody.scrollTop = chatBody.scrollHeight;
  };

  /**
   * Muestra un mensaje de ayuda cuando el área de chat está vacía.
   * Orienta al usuario sobre cómo interactuar con el asistente.
   */
  const showEmptyHelp = () => {
    if (chatBody.children.length) return; // No mostrar si ya hay mensajes
    const box = document.createElement('div');
    box.className = 'chatbot__empty';
    box.innerHTML = '<strong>Consejo:</strong> usa los botones rápidos o escribe tu pregunta. También puedes usar el botón de menú para volver al inicio, limpiar conversación o abrir WhatsApp.';
    chatBody.appendChild(box);
  };

  // ── Menú principal ───────────────────────────────────────────

  /**
   * Muestra el menú principal del chatbot con todas las opciones disponibles.
   * Es el punto de entrada estándar de cada nueva conversación.
   */
  const showMainMenu = () => {
    botReply('👋 ¡Hola! Estoy aquí para ayudarte.<br>¿En qué te puedo asistir hoy?');
    addQuickReplies([
      { label: '🛒 Ventas y productos',   payload: 'Ventas y productos' },
      { label: '🛠️ Soporte técnico',      payload: 'Soporte técnico' },
      { label: '📅 Agendar cita',          payload: 'Agendar cita' },
      { label: '📍 Ubicación y horarios',  payload: 'Ubicación y horarios' },
      { label: '👤 Hablar con un asesor', payload: 'Hablar con un asesor' },
      { label: '🚪 Salir',                payload: 'salir' },
    ]);
  };

  // ── Conversión de texto plano a HTML seguro ──────────────────

  /**
   * Convierte patrones conocidos de contacto en enlaces HTML seguros (anclas <a>).
   * Solo transforma patrones predefinidos (WhatsApp, teléfono, correo) para
   * evitar la inserción arbitraria de HTML desde el archivo JSON.
   * @param {string} text - Texto plano proveniente de la respuesta del FAQ
   * @returns {string} Texto con los patrones convertidos a enlaces clicables
   */
  const safeLinkify = (text) => {
    return text
      // Enlace al catálogo de WhatsApp Business
      .replace(
        /https:\/\/wa\.me\/c\/593992309063/g,
        '<a target="_blank" rel="noopener" href="https://wa.me/c/593992309063">catálogo WhatsApp</a>'
      )
      // Número de WhatsApp/teléfono → enlace de chat directo
      .replace(
        /\+593\s?992309063/g,
        '<a target="_blank" rel="noopener" href="https://wa.me/593992309063">+593 992309063</a>'
      )
      // Correo electrónico → enlace mailto
      .replace(
        /javierqu74@gmail\.com/g,
        '<a href="mailto:javierqu74@gmail.com">javierqu74@gmail.com</a>'
      );
  };

  // ── Motor de búsqueda en el FAQ ──────────────────────────────

  /**
   * Busca una respuesta en el FAQ comparando el texto normalizado del usuario
   * con las preguntas de cada ítem cargado desde faq.json.
   *
   * Estrategia de coincidencia (en orden de prioridad):
   *   1. Coincidencia exacta: el texto normalizado del usuario es idéntico a la pregunta.
   *   2. Coincidencia por inclusión: la pregunta del FAQ está contenida dentro
   *      del mensaje del usuario (útil para frases con palabras extra).
   *      Solo se aplica si la pregunta tiene 4 o más caracteres normalizados.
   *
   * @param {string} userTextNorm - Texto del usuario ya normalizado con normalize()
   * @returns {string|null} Texto de la respuesta encontrada, o null si no hay coincidencia
   */
  const getFaqAnswer = (userTextNorm) => {
    if (!state.faq?.items) return null; // FAQ no cargado todavía

    for (const item of state.faq.items) {
      const qs = Array.isArray(item.questions) ? item.questions : [];
      for (const q of qs) {
        const qn = normalize(q);
        if (!qn) continue;
        // Prioridad 1: coincidencia exacta con la pregunta del FAQ
        if (userTextNorm === qn) return item.answer;
        // Prioridad 2: la pregunta del FAQ está contenida en el texto del usuario
        if (userTextNorm.includes(qn) && qn.length >= 4) return item.answer;
      }
    }
    return null;
  };

  // ── Control de visibilidad del panel ─────────────────────────

  /**
   * Muestra u oculta el panel del chatbot con animación CSS (clase 'is-hidden').
   * Usa el atributo hidden para accesibilidad y requestAnimationFrame para la transición.
   * @param {boolean} visible - true para mostrar, false para ocultar
   */
  const setPanelVisible = (visible) => {
    if (visible) {
      chatPanel.hidden = false;
      requestAnimationFrame(() => chatPanel.classList.remove('is-hidden'));
      chatFab?.setAttribute('aria-expanded', 'true');
    } else {
      chatPanel.classList.add('is-hidden');
      chatFab?.setAttribute('aria-expanded', 'false');
      // Oculta el elemento del DOM luego de que la transición CSS (220ms) termina
      setTimeout(() => {
        if (chatPanel.classList.contains('is-hidden')) {
          chatPanel.hidden = true;
        }
      }, 220);
    }
  };

  /**
   * Abre el chatbot y carga el FAQ desde el servidor si es la primera vez.
   * La carga del JSON es asíncrona y solo ocurre una vez por sesión de página.
   */
  const openChat = async () => {
    setPanelVisible(true);

    if (!state.loaded) {
      try {
        // Carga el archivo JSON de preguntas frecuentes (cache: no-store = siempre actualizado)
        const res = await fetch(DATA_URL, { cache: 'no-store' });
        state.faq = await res.json();
        state.loaded = true;
        state.needsMenu = false;
        showMainMenu(); // Mostrar el menú principal una vez cargado el FAQ
      } catch (e) {
        // Error de red o de parsing del JSON: mostrar mensaje de fallback
        botReply('No pude cargar la base de conocimiento del chatbot. Por favor recarga la página o contáctanos por WhatsApp al +593 992309063.');
      }
    }

    if (state.needsMenu) {
      state.needsMenu = false;
      showMainMenu();
    }

    showEmptyHelp();
    setTimeout(() => chatInput?.focus(), 80); // Foco automático para mejorar la UX
  };

  /** Cierra el panel del chatbot y devuelve el foco al botón FAB. */
  const closeChat = () => {
    if (chatPanel.hidden) return;
    setPanelVisible(false);
    chatFab?.focus();
  };

  /**
   * Reinicia completamente la conversación: limpia todos los mensajes del DOM
   * y resetea el estado de la sesión (flujos, datos recolectados, pasos).
   * @param {Object} options
   * @param {boolean} options.showMenu - Si true, muestra el menú principal al reiniciar
   */
  const resetConversation = ({ showMenu = true } = {}) => {
    window.clearTimeout(state.typingTimer);
    chatBody.innerHTML = ''; // Limpiar todos los mensajes del área de chat

    // Resetear todas las variables de estado de la sesión
    state.flow       = null;
    state.userName   = null;
    state.deviceType = null;
    state.os         = null;
    state.since      = null;
    state.problem    = null;
    state.sector     = null;
    state.step       = 0;
    state.needsMenu  = showMenu;

    if (showMenu) {
      showMainMenu();
    } else {
      showEmptyHelp();
    }
  };

  // ── Flujo: Agendamiento de cita técnica ──────────────────────

  /**
   * Inicia el flujo guiado de agendamiento de cita para servicio técnico en tienda.
   * Recolecta 3 datos: nombre del usuario, tipo de equipo y descripción del problema.
   * Al completarse, genera un enlace a WhatsApp con los datos precargados en el mensaje.
   */
  const startServiceFlow = () => {
    // Activar el flujo y resetear los datos recolectados previamente
    state.flow       = 'service';
    state.step       = 0;
    state.userName   = null;
    state.deviceType = null;
    state.problem    = null;

    botReply(
      '✅ <strong>Agendar cita (servicio técnico)</strong><br><br>' +
      'Las reparaciones se realizan bajo cita. Para agendar, envíame estos 3 datos en un solo mensaje:<br>' +
      '1) Tu nombre<br>2) El equipo (Laptop / PC / Impresora / Otro)<br>3) El problema<br><br>' +
      'Ejemplo: <em>Javier, PC, está muy lenta</em>'
    );
  };

  /**
   * Procesa cada mensaje del usuario dentro del flujo de cita técnica.
   * Acepta los 3 datos separados por coma en un solo mensaje, o recolecta
   * cada dato en un paso separado si el usuario no los envía todos juntos.
   *
   * Pasos del flujo:
   *   step 0 → recolectar nombre (y opcionalmente equipo y problema)
   *   step 1 → recolectar tipo de equipo
   *   step 2 → recolectar descripción del problema
   *   step 99 → flujo completado, generar enlace de WhatsApp
   *
   * @param {string} msg - Mensaje enviado por el usuario en este paso
   */
  const handleServiceFlow = (msg) => {
    const raw = (msg || '').trim();
    // Validación de entrada: no procesar mensajes vacíos o solo espacios
    if (!raw) {
      botReply('Por favor escribe una respuesta para continuar con el agendamiento.');
      return;
    }

    // Intentar separar los datos por coma (formato completo: Nombre, Equipo, Problema)
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);

    if (state.step === 0) {
      if (parts.length >= 3) {
        // Formato completo recibido: asignar los 3 datos de una vez
        state.userName   = parts[0];
        state.deviceType = parts[1];
        state.problem    = parts.slice(2).join(', ');
        state.step = 99; // Saltar directo al paso final
      } else if (parts.length === 2) {
        // Nombre y equipo provistos, falta el problema
        state.userName   = parts[0];
        state.deviceType = parts[1];
        state.step = 2;
        botReply('Perfecto ✅. Ahora dime brevemente el problema (ej: "está muy lenta / no enciende / no imprime").');
        return;
      } else if (parts.length === 1) {
        // Solo el nombre: faltan equipo y problema
        state.userName = parts[0];
        state.step = 1;
        botReply(`Gracias, ${escapeHtml(state.userName)}. ¿Qué equipo es? (Laptop / PC / Impresora / Otro)`);
        return;
      } else {
        botReply('Para agendar necesito el formato: <em>Nombre, Equipo, Problema</em>. Ej: <em>Javier, PC, está muy lenta</em>');
        return;
      }
    }

    if (state.step === 1) {
      // Paso 1: recolectar tipo de equipo
      state.deviceType = raw;
      state.step = 2;
      botReply('Listo ✅. Ahora dime brevemente el problema (ej: "está muy lenta / no enciende / se apaga").');
      return;
    }

    if (state.step === 2) {
      // Paso 2: recolectar descripción del problema
      state.problem = raw;
      state.step = 99;
    }

    // ── Paso 99: generar enlace de WhatsApp con el resumen de la cita ──
    const resumenTxt =
      `Hola, quiero agendar una cita.\n\n` +
      `Nombre: ${state.userName}\n` +
      `Equipo: ${state.deviceType}\n` +
      `Problema: ${state.problem}`;

    // Codificar el resumen como parámetro en la URL de WhatsApp (RFC 3986)
    const whatsappUrl = `https://wa.me/593992309063?text=${encodeURIComponent(resumenTxt)}`;

    botReply(
      `✅ <strong>Listo, ${escapeHtml(state.userName)}</strong>. Para agendar la cita, abre WhatsApp aquí:<br>` +
      `<a target="_blank" rel="noopener" href="${whatsappUrl}">Agendar por WhatsApp</a><br><br>` +
      `O escríbenos al <a target="_blank" rel="noopener" href="https://wa.me/593992309063">+593 992309063</a>.`
    );

    state.flow = null; // Finalizar el flujo y volver al modo libre
  };

  // ── Flujo: Servicio a domicilio ───────────────────────────────

  /**
   * Inicia el flujo guiado para coordinar una visita técnica a domicilio.
   * Recolecta 3 datos: nombre del usuario, sector o barrio, y tipo de equipo.
   * Al completarse, genera un enlace a WhatsApp con los datos precargados.
   */
  const startDomicilioFlow = () => {
    // Activar el flujo de domicilio y resetear los datos recolectados
    state.flow       = 'domicilio';
    state.step       = 0;
    state.userName   = null;
    state.sector     = null;
    state.deviceType = null;

    botReply(
      '🏠 <strong>Servicio a domicilio</strong><br><br>' +
      'Para coordinar la visita técnica, envíame estos 3 datos en un solo mensaje:<br>' +
      '1) Tu nombre<br>2) Tu sector o barrio<br>3) El equipo<br><br>' +
      'Ejemplo: <em>Javier, Calderón, Laptop</em>'
    );
  };

  /**
   * Procesa cada mensaje del usuario dentro del flujo de servicio a domicilio.
   * Acepta los 3 datos en un solo mensaje o en pasos separados.
   *
   * Pasos del flujo:
   *   step 0 → recolectar nombre (y opcionalmente sector y equipo)
   *   step 1 → recolectar sector o barrio
   *   step 2 → recolectar tipo de equipo
   *   step 99 → flujo completado, generar enlace de WhatsApp
   *
   * @param {string} msg - Mensaje del usuario en este paso
   */
  const handleDomicilioFlow = (msg) => {
    const raw = (msg || '').trim();
    // Validación: rechazar mensajes vacíos
    if (!raw) {
      botReply('Por favor escribe una respuesta para continuar con la solicitud de domicilio.');
      return;
    }

    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);

    if (state.step === 0) {
      if (parts.length >= 3) {
        // Formato completo: "Javier, Calderón, Laptop"
        state.userName   = parts[0];
        state.sector     = parts[1];
        state.deviceType = parts.slice(2).join(', ');
        state.step = 99;
      } else if (parts.length === 2) {
        // Nombre y sector, falta el equipo
        state.userName = parts[0];
        state.sector   = parts[1];
        state.step = 2;
        botReply('Perfecto ✅. ¿Qué equipo necesitas que revisemos? (Laptop / PC / Impresora / Otro)');
        return;
      } else if (parts.length === 1) {
        // Solo el nombre: faltan sector y equipo
        state.userName = parts[0];
        state.step = 1;
        botReply(`Gracias, ${escapeHtml(state.userName)}. ¿En qué sector o barrio estás?`);
        return;
      } else {
        botReply('Para el domicilio necesito: <em>Nombre, Sector, Equipo</em>. Ej: <em>Javier, Calderón, Laptop</em>');
        return;
      }
    }

    if (state.step === 1) {
      // Paso 1: recolectar sector o barrio
      state.sector = raw;
      state.step = 2;
      botReply('¿Qué equipo necesitas que revisemos? (Laptop / PC / Impresora / Otro)');
      return;
    }

    if (state.step === 2) {
      // Paso 2: recolectar tipo de equipo
      state.deviceType = raw;
      state.step = 99;
    }

    // ── Paso 99: generar enlace de WhatsApp con el resumen del domicilio ──
    const resumenTxt =
      `Hola, necesito servicio técnico a domicilio.\n\n` +
      `Nombre: ${state.userName}\n` +
      `Sector: ${state.sector}\n` +
      `Equipo: ${state.deviceType}`;

    const whatsappUrl = `https://wa.me/593992309063?text=${encodeURIComponent(resumenTxt)}`;

    botReply(
      `✅ <strong>Listo, ${escapeHtml(state.userName)}</strong>. Coordina la visita por WhatsApp:<br>` +
      `<a target="_blank" rel="noopener" href="${whatsappUrl}">Coordinar visita por WhatsApp</a><br><br>` +
      `O escríbenos al <a target="_blank" rel="noopener" href="https://wa.me/593992309063">+593 992309063</a>.`
    );

    state.flow = null; // Finalizar el flujo de domicilio
  };

  // ── Detección de intención por palabras clave ─────────────────

  /**
   * Detecta si el mensaje del usuario contiene palabras o frases relacionadas
   * con problemas técnicos o solicitud de servicio de reparación en tienda.
   * Se usa como respaldo cuando el FAQ no tiene una respuesta exacta.
   * @param {string} tNorm - Texto normalizado del usuario
   * @returns {boolean} true si se detecta intención de soporte técnico
   */
  const isServiceIntent = (tNorm) => {
    const keywords = [
      'agendar cita', 'cita', 'citas', 'agendar',
      'necesito servicio tecnico', 'necesito servicio técnico',
      'servicio tecnico', 'servicio técnico',
      'reparacion', 'reparación', 'mantenimiento',
      'arreglo', 'arreglos', 'diagnostico', 'diagnóstico',
      'mi laptop', 'mi pc', 'no prende', 'no enciende',
      'pantalla', 'teclado', 'bisagra', 'puerto',
      'se calienta', 'se apaga', 'formateo', 'windows',
      'impresora', 'router', 'red', 'internet', 'wifi', 'wi fi',
      'lento', 'lenta', 'va lento', 'muy lento',
      'se traba', 'se pega', 'congelado', 'congelada',
      'pantallazo', 'pantallazo azul', 'virus'
    ];
    return keywords.some(k => tNorm.includes(normalize(k)));
  };

  /**
   * Detecta si el mensaje contiene intención de solicitar servicio a domicilio.
   * Se prioriza sobre isServiceIntent para derivar al flujo correcto.
   * @param {string} tNorm - Texto normalizado del usuario
   * @returns {boolean} true si se detecta intención de visita a domicilio
   */
  const isDomicilioIntent = (tNorm) => {
    const keywords = [
      'domicilio', 'a domicilio', 'van a mi casa', 'visita tecnica',
      'visita técnica', 'servicio en casa', 'retiro', 'delivery',
      'vienen a mi casa', 'pueden venir', 'ir a mi casa'
    ];
    return keywords.some(k => tNorm.includes(normalize(k)));
  };

  // ── Función central de respuesta ─────────────────────────────

  /**
   * Procesa cada mensaje del usuario y determina la respuesta adecuada.
   *
   * Orden de prioridad de las reglas:
   *   1. Comandos de control (salir, cerrar, reiniciar)
   *   2. Comandos de navegación (menú, inicio, ayuda)
   *   3. Flujo activo de cita técnica → handleServiceFlow()
   *   4. Flujo activo de domicilio → handleDomicilioFlow()
   *   5. Acceso directo al flujo de cita (palabras exactas)
   *   6. Búsqueda en el FAQ → getFaqAnswer()
   *   7. Detección de intención de domicilio → startDomicilioFlow()
   *   8. Detección de intención técnica → startServiceFlow()
   *   9. Respuesta por defecto con opciones de recuperación
   *
   * @param {string} userText - Texto ingresado por el usuario (sin procesar)
   */
  const respond = (userText) => {
    const t = (userText || '').trim();
    if (!t) return; // Ignorar envíos vacíos

    // Mostrar el mensaje del usuario en el chat (escapado para evitar XSS)
    addBubble(escapeHtml(t), 'me');
    const tNorm = normalize(t);

    // ── Regla 1: Comandos de control de sesión ──
    if (['salir', 'cerrar', 'finalizar', 'terminar', 'reiniciar chat', 'reiniciar'].includes(tNorm)) {
      resetConversation({ showMenu: false });
      closeChat();
      return;
    }

    // ── Regla 2: Comandos de navegación al menú principal ──
    if (['menu', 'menú', 'inicio', 'ayuda', 'opciones', 'volver al menu', 'volver al menú'].includes(tNorm)) {
      showMainMenu();
      return;
    }

    // ── Regla 3: Flujo de cita técnica activo ──
    if (state.flow === 'service') {
      handleServiceFlow(t);
      return;
    }

    // ── Regla 4: Flujo de domicilio activo ──
    if (state.flow === 'domicilio') {
      handleDomicilioFlow(t);
      return;
    }

    // ── Regla 5: Acceso directo al flujo de agendamiento por palabras exactas ──
    if (['agendar cita', 'agendar', 'cita', 'citas', 'turno', 'reservar'].includes(tNorm)) {
      startServiceFlow();
      return;
    }

    // ── Regla 6: Búsqueda en la base de conocimiento FAQ (archivo JSON) ──
    const faqAnswer = getFaqAnswer(tNorm);
    if (faqAnswer) {
      // Convertir saltos de línea del JSON en <br> HTML y activar enlaces clicables
      botReply(safeLinkify(faqAnswer).replace(/\n/g, '<br>'));
      return;
    }

    // ── Regla 7: Detección de intención de domicilio por palabras clave ──
    if (isDomicilioIntent(tNorm)) {
      startDomicilioFlow();
      return;
    }

    // ── Regla 8: Detección de intención de soporte técnico por palabras clave ──
    if (isServiceIntent(tNorm)) {
      startServiceFlow();
      return;
    }

    // ── Regla 9: Respuesta por defecto (el sistema no reconoció la consulta) ──
    botReply(
      safeLinkify(
        'Para darte una respuesta correcta, necesito confirmar esta información. ✅\n\n' +
        '¿Tu consulta es sobre 🛒 ventas/productos, 🛠️ soporte técnico, 📅 agendar cita o 📍 ubicación/horarios? ' +
        'Si prefieres, escribe "hablar con un asesor" y te comparto el contacto.'
      ).replace(/\n/g, '<br>')
    );

    // Ofrecer opciones de recuperación para no dejar al usuario sin salida
    addQuickReplies([
      { label: 'Volver al menú',           payload: 'menu' },
      { label: '👤 Hablar con un asesor', payload: 'Hablar con un asesor' },
      { label: '🚪 Salir',                payload: 'salir' },
    ]);
  };

  // ── Event Listeners — Conexión de la UI con la lógica ────────

  // Botón flotante FAB (💬): alterna entre abrir y cerrar el panel del chat
  chatFab?.addEventListener('click', () => {
    if (chatPanel.hidden) openChat();
    else closeChat();
  });

  // Botón minimizar (—): cierra el panel sin limpiar la conversación
  chatMinimize?.addEventListener('click', closeChat);

  // Botón menú (⌂): abre el chat y muestra el menú principal de opciones
  chatMenuBtn?.addEventListener('click', () => {
    openChat();
    showMainMenu();
  });

  // Botón limpiar (↺): reinicia completamente la conversación y muestra el menú
  chatClear?.addEventListener('click', () => resetConversation({ showMenu: true }));

  // Formulario de envío: captura el texto y lo procesa con respond()
  chatForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = chatInput.value;
    if (!msg.trim()) return; // Ignorar envíos con solo espacios en blanco
    chatInput.value = '';    // Limpiar el campo después de enviar
    respond(msg);
    chatInput.focus();       // Mantener el foco en el campo para el siguiente mensaje
  });

  // Chips de acceso rápido del HTML: abren el chat y envían la pregunta predefinida
  chips.forEach(ch => {
    ch.addEventListener('click', () => {
      openChat();
      const q = ch.getAttribute('data-q');
      if (q) respond(q);
    });
  });

  // Tecla Escape: cierra el panel del chat si está abierto (accesibilidad)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !chatPanel.hidden) closeChat();
  });

})();
