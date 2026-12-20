# Reglas para agentes

Web estática con la historia de la filosofía: línea temporal y grafo de influencias. Un script de Python lee un vault de Obsidian y genera el JSON que carga la web. El plan completo está en `PLAN.md`; las tareas, en `TAREAS.md`.

## Antes de empezar

1. Busca tu tarea en `TAREAS.md`. Sin tarea asignada, no hay trabajo.
2. Lee el contrato que te toca: `contratos/vault.md` (generador) o `contratos/datos.md` (generador y web). Si un contrato y `PLAN.md` difieren, manda el contrato.
3. Trabaja en tu propia rama y carpeta: `git worktree add ../mapa-<agente> -b <agente>/<ID>-<tema>`. Prefijos: `claude/`, `copilot/`, `antigravity/`, `opencode/`.

## Límites

- Toca **solo** los ficheros que lista tu tarea, más tu propia entrada en `TAREAS.md`.
- **El vault `~/Desktop/Filosofía` es de solo lectura.** Solo escriben en él Jaime y la skill `lectura`. Los tests usan `tests/vault_ejemplo/`, nunca el vault real.
- **No cambies los contratos** (`contratos/`). Si te falta algo, añade una tarea para Claude Code en `TAREAS.md` y explica qué necesitas.
- Sin frameworks, bundlers, npm ni servidor. Generador: Python 3 con stdlib y PyYAML. Web: HTML, CSS y JS, con librerías solo desde cdn.jsdelivr.net y con la versión fijada.
- No inventes datos. Una fecha o influencia que no puedas respaldar se deja en `null` o fuera de la lista, y se dice en la nota de entrega.
- No publiques citas largas ni pasajes de traducciones: solo los campos que define `contratos/datos.md`.
- **La biblioteca guarda sus datos en otro repo, privado** (`contratos/biblioteca.md`). Nada de él se copia aquí: este repo es público.
- `web/datos.json` lo escribe `generar.py`; no se edita a mano.

## Al terminar

1. Ejecuta los tests: `python3 -m unittest discover tests` si tocas Python y `node --test tests/*.test.mjs` si tocas `web/biblioteca/`.
2. Haz commit en tu rama. No fusiones en `main`.
3. Pon la tarea en `en revisión` y añade una nota de 3-5 líneas: qué hiciste, qué no y qué dudas quedan.

Claude Code revisa con `git diff main...<rama>` y decide: fusionar, corregir o descartar. Jaime fusiona lo aprobado.

## Estilo

Textos, nombres de campos y mensajes en español. Ficheros en UTF-8.
