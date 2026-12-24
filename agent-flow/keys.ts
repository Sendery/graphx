/** Identifica a un agente en el mapa: la rama y, si es una tarea, su id. */
export const nodeKey = (run: string, task?: string) => task === undefined ? run : `${run}
${task}`;
