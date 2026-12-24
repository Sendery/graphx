import type { FlowLang, FlowTone } from "./types.js";

const en = {
  tones: { active: "Working", waiting: "Waiting", complete: "Done", error: "Failed", idle: "Idle" } as Record<FlowTone, string>,
  counted: { active: "Working", waiting: "Waiting", complete: "Done", error: "Failed", idle: "Idle" } as Record<FlowTone, string>,
  map: "Agent map", mapView: "Map", timeline: "Timeline", coordinator: "Coordinator", subagent: "Subagent",
  task: "task", tasks: "tasks", tokens: "tokens", context: "context", cost: "Cost reported by this session",
  contextTitle: (input: string, window: string) => `${input} of ${window} tokens in context at the last request`,
  monitor: "Monitor", loop: "Loop", background: "Background job", shell: "Shell", backgroundTasks: "Background tasks",
  lastActivity: "Last activity", started: "Started", attempt: "Attempt", recorded: "Recorded", returned: "Returned",
  waitingFor: "Waiting for", failed: "Failed", fold: "Collapse", unfold: "Expand",
  empty: "No sessions in view", showMinimap: "Show minimap", hideMinimap: "Hide minimap",
  minimap: "Minimap. Click to center, or press Enter to fit all.",
  zoomIn: "Zoom in", zoomOut: "Zoom out", fitAll: "Fit all",
  help: "Arrow keys pan, plus and minus zoom, 0 fits the map. On an agent, arrow keys move to the nearest one.",
  navigation: "Map navigation.",
  elapsed: "Elapsed", spent: "Cost", filter: "Filter by state", critical: "Critical path", foldDone: "Collapse finished",
  criticalHelp: "The chain of work that set the total duration",
  play: "Play", pause: "Pause", speed: "Playback speed", cursor: "Time cursor", end: "Go to the end",
  close: "Close", events: "Activity", links: "Connections", delegated: "Delegated work", noEvents: "No recorded activity.",
  duration: "Duration", model: "Model", branch: "Branch", state: "State", files: "Files", seek: "Go to this moment",
  delegatedBy: "Delegated by", concurrency: "agents working at once", view: "View", total: "of", detail: "Agent details",
  more: (count: number) => `${count} more`, moreHelp: "Show the branches below",
  relay: "Handoff", file: "Shared file", self: "Main agent",
};
export type FlowStrings = typeof en;

const es: FlowStrings = {
  tones: { active: "Trabajando", waiting: "En espera", complete: "Terminado", error: "Fallido", idle: "Inactivo" },
  counted: { active: "Trabajando", waiting: "En espera", complete: "Terminados", error: "Fallidos", idle: "Inactivos" },
  map: "Mapa de agentes", mapView: "Mapa", timeline: "Cronología", coordinator: "Coordinador", subagent: "Subagente",
  task: "tarea", tasks: "tareas", tokens: "tokens", context: "contexto", cost: "Coste declarado por esta sesión",
  contextTitle: (input, window) => `${input} de ${window} tokens en contexto en la última petición`,
  monitor: "Monitor", loop: "Bucle", background: "Proceso en segundo plano", shell: "Shell", backgroundTasks: "Tareas en segundo plano",
  lastActivity: "Última actividad", started: "Empezó", attempt: "Intento", recorded: "Grabado", returned: "Ha vuelto",
  waitingFor: "Espera", failed: "Falló", fold: "Plegar", unfold: "Desplegar",
  empty: "No hay sesiones a la vista", showMinimap: "Mostrar el minimapa", hideMinimap: "Ocultar el minimapa",
  minimap: "Minimapa. Haz clic para centrar o pulsa Intro para encajar todo.",
  zoomIn: "Acercar", zoomOut: "Alejar", fitAll: "Encajar",
  help: "Las flechas desplazan, más y menos cambian el zoom y 0 encaja el mapa. En un agente, las flechas pasan al más cercano.",
  navigation: "Navegación del mapa.",
  elapsed: "Tiempo", spent: "Coste", filter: "Filtrar por estado", critical: "Camino crítico", foldDone: "Plegar terminadas",
  criticalHelp: "La cadena de trabajo que determinó la duración total",
  play: "Reproducir", pause: "Pausar", speed: "Velocidad de reproducción", cursor: "Cursor de tiempo", end: "Ir al final",
  close: "Cerrar", events: "Actividad", links: "Conexiones", delegated: "Trabajo delegado", noEvents: "Sin actividad grabada.",
  duration: "Duración", model: "Modelo", branch: "Rama", state: "Estado", files: "Ficheros", seek: "Ir a este momento",
  delegatedBy: "Delegado por", concurrency: "agentes trabajando a la vez", view: "Vista", total: "de", detail: "Detalle del agente",
  more: (count) => `${count} más`, moreHelp: "Ver las ramas de abajo",
  relay: "Relevo", file: "Fichero compartido", self: "Agente principal",
};

export const strings = (lang?: FlowLang): FlowStrings => lang === "es" ? es : en;

/** 850 → «<1s», 42 000 → «42s», 252 000 → «4m 12s», 3 840 000 → «1h 04m». */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (ms < 1000) return "<1s";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export const formatCost = (cost: number) => `$${cost.toFixed(cost > 0 && cost < 0.01 ? 3 : 2)}`;
const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export const formatCount = (value: number) => compactNumber.format(value);
