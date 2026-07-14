/**
 * Ars Diabolica - Gothic 90s Paint
 * Arquitectura de Software & Lógica de Canvas
 */

class GothicPaintApp {
    constructor() {
        // 1. Elementos del DOM
        this.canvas = document.getElementById('main-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.container = this.canvas.parentElement;
        
        this.btnBrush = document.getElementById('btn-brush');
        this.btnEraser = document.getElementById('btn-eraser');
        this.btnUndo = document.getElementById('btn-undo');
        this.btnClear = document.getElementById('btn-clear');
        this.btnDownload = document.getElementById('btn-download');
        this.brushSlider = document.getElementById('brush-slider');

        // 2. Estado de la Aplicación (State)
        this.isDrawing = false;
        this.lastX = 0;
        this.lastY = 0;
        this.currentTool = 'brush'; // 'brush' o 'eraser'
        this.brushSize = parseInt(this.brushSlider.value, 10);
        
        // Historial para el sistema de "Deshacer" (Memento Pattern)
        // Guardamos ImageData para una restauración instantánea sin parpadeos
        this.history = [];
        this.maxHistoryLength = 15; // Límite de seguridad para RAM en móviles

        // 3. Inicialización
        this.init();
    }

    init() {
        // Ajustar el canvas al tamaño de pantalla y configurar DPI alta densidad (Retina)
        this.resizeCanvas(false);

        // Vincular Eventos (Listeners)
        this.setupEvents();

        // Configuración inicial del pincel
        this.updateBrushSettings();
    }

    /**
     * Resuelve el reto de pantallas borrosas (DPI / Retina)
     * @param {boolean} preserveContent - Si es true, intenta re-dibujar lo que ya estaba pintado
     */
    resizeCanvas(preserveContent = true) {
        let tempImage = null;
        const rect = this.container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;

        // Si hay que preservar el contenido antes de redimensionar
        if (preserveContent) {
            tempImage = this.canvas.toDataURL();
        }

        // Ajustamos la resolución interna del Canvas (Píxeles reales en pantalla)
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;

        // Escalamos el contexto para que las coordenadas de JS sigan mapeando 1:1 en CSS
        this.ctx.scale(dpr, dpr);

        // El redimensionamiento limpia los estilos del contexto, los reestablecemos:
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.updateBrushSettings();

        // Si teníamos un dibujo previo, lo volvemos a pintar ajustado a la nueva escala
        if (preserveContent && tempImage) {
            const img = new Image();
            img.onload = () => {
                this.ctx.drawImage(img, 0, 0, rect.width, rect.height);
            };
            img.src = tempImage;
        }
    }

    /**
     * Aplica los parámetros actuales del pincel/borrador al contexto del Canvas
     */
    updateBrushSettings() {
        this.ctx.lineWidth = this.brushSize;

        if (this.currentTool === 'eraser') {
            // El borrador real usa 'destination-out' para volver transparentes los píxeles
            this.ctx.globalCompositeOperation = 'destination-out';
        } else {
            // El pincel pinta encima con color blanco medieval
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.strokeStyle = '#ffffff';
        }
    }

    /**
     * Captura coordenadas precisas del Mouse o Toque (Mobile)
     */
    getCoordinates(e) {
        const rect = this.canvas.getBoundingClientRect();
        let clientX, clientY;

        // Verificar si es un evento táctil de celular
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }

        // Retornamos las coordenadas relativas al canvas en escala CSS
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    }

    /**
     * Inicializa un trazo
     */
    startDrawing(e) {
        // Evitamos comportamiento de scroll en celulares mientras se dibuja
        if (e.cancelable) e.preventDefault();

        this.isDrawing = true;
        const { x, y } = this.getCoordinates(e);
        this.lastX = x;
        this.lastY = y;

        // SISTEMA DESHACER: Tomamos una "foto" del lienzo ANTES de alterarlo
        this.saveStateToHistory();
    }

    /**
     * Ejecuta el dibujo de línea continua (Interpolación de puntos)
     */
    draw(e) {
        if (!this.isDrawing) return;
        if (e.cancelable) e.preventDefault();

        const { x, y } = this.getCoordinates(e);

        this.ctx.beginPath();
        this.ctx.moveTo(this.lastX, this.lastY);
        this.ctx.lineTo(x, y);
        this.ctx.stroke();

        this.lastX = x;
        this.lastY = y;
    }

    /**
     * Finaliza el trazo
     */
    stopDrawing() {
        this.isDrawing = false;
        this.ctx.beginPath(); // Reseteamos la ruta actual
    }

    /**
     * Guarda el estado actual en la pila de historial (Historial Circular de seguridad)
     */
    saveStateToHistory() {
        if (this.history.length >= this.maxHistoryLength) {
            this.history.shift(); // Removemos el estado más antiguo si superamos el límite
        }
        // Capturamos los píxeles reales del Canvas
        const snapshot = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
        this.history.push(snapshot);
    }

    /**
     * Aplica el último estado guardado
     */
    undo() {
        if (this.history.length > 0) {
            // Extraemos el último estado de la pila
            const previousState = this.history.pop();
            
            // Reemplazamos los píxeles del lienzo de manera instantánea
            this.ctx.putImageData(previousState, 0, 0);
        }
    }

    /**
     * Limpia por completo el Lienzo reseteando el sistema
     */
    clearCanvas() {
        // Permite deshacer la acción de limpiar si se presionó por error
        this.saveStateToHistory();

        // Limpieza absoluta de coordenadas lógicas
        this.ctx.save();
        this.ctx.setTransform(1, 0, 0, 1, 0, 0); // Reseteo temporal de escala
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.restore();
    }

    /**
     * Genera la descarga fusionando el trazo sobre un fondo negro sólido
     */
    download() {
        // Solución técnica: Como el lienzo tiene fondo transparente para el borrador,
        // al descargar creamos un Canvas virtual, le pintamos fondo negro y encima el dibujo.
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = this.canvas.width;
        exportCanvas.height = this.canvas.height;
        const exportCtx = exportCanvas.getContext('2d');

        // 1. Fondo negro sólido medieval
        exportCtx.fillStyle = '#000000';
        exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

        // 2. Volcamos nuestro dibujo transparente encima
        exportCtx.drawImage(this.canvas, 0, 0);

        // 3. Formateo dinámico de fecha/hora para el nombre del archivo
        const date = new Date().toISOString().slice(0, 10);
        const time = new Date().toTimeString().slice(0, 5).replace(':', '-');
        const filename = `ars_diabolica_${date}_${time}.png`;

        // 4. Disparo de descarga
        const link = document.createElement('a');
        link.download = filename;
        link.href = exportCanvas.toDataURL('image/png');
        link.click();
    }

    /**
     * Configuración y asignación de todos los Event Listeners del DOM
     */
    setupEvents() {
        // --- Eventos de Mouse ---
        this.canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        this.canvas.addEventListener('mousemove', (e) => this.draw(e));
        window.addEventListener('mouseup', () => this.stopDrawing());

        // --- Eventos Táctiles (Mobile) ---
        // Con las opciones 'passive: false' obligamos al navegador a respetar preventDefault()
        this.canvas.addEventListener('touchstart', (e) => this.startDrawing(e), { passive: false });
        this.canvas.addEventListener('touchmove', (e) => this.draw(e), { passive: false });
        window.addEventListener('touchend', () => this.stopDrawing());

        // --- Evento de Cambio de Tamaño de Pantalla ---
        // Usamos un pequeño delay para evitar llamadas excesivas al rotar el celular
        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => this.resizeCanvas(true), 200);
        });

        // --- Eventos de UI / Controles ---
        this.btnBrush.addEventListener('click', () => {
            this.btnEraser.classList.remove('active');
            this.btnBrush.classList.add('active');
            this.currentTool = 'brush';
            this.updateBrushSettings();
        });

        this.btnEraser.addEventListener('click', () => {
            this.btnBrush.classList.remove('active');
            this.btnEraser.classList.add('active');
            this.currentTool = 'eraser';
            this.updateBrushSettings();
        });

        this.brushSlider.addEventListener('input', (e) => {
            this.brushSize = parseInt(e.target.value, 10);
            this.updateBrushSettings();
        });

        this.btnUndo.addEventListener('click', () => this.undo());
        this.btnClear.addEventListener('click', () => this.clearCanvas());
        this.btnDownload.addEventListener('click', () => this.download());
    }
}

// Inicializar la aplicación una vez cargado el DOM
document.addEventListener('DOMContentLoaded', () => {
    new GothicPaintApp();
});