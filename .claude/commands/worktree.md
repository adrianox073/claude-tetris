---
description: Crea un git worktree en .trees/ y ejecuta en él las instrucciones, aislado del código principal
argument-hint: <instrucciones a ejecutar>
disable-model-invocation: true
---

Implementa las siguientes instrucciones en un git worktree nuevo, sin tocar el código principal:

<instrucciones>
$ARGUMENTS
</instrucciones>

Si las instrucciones están vacías, pregunta qué hay que hacer y no crees nada todavía.

## 1. Crear el worktree

1. Deduce de las instrucciones un nombre corto en kebab-case, sin espacios ni acentos (p. ej. `menu-pausa`). Si el usuario indica un nombre, usa ese.
2. Sitúate en la raíz del repositorio principal: es la primera entrada de `git worktree list`, aunque la sesión esté dentro de otro worktree.
3. Comprueba que no existan ya ni la carpeta `.trees/<nombre>` ni la rama `<nombre>` (`git branch --list <nombre>`). Si existe alguna, elige otro nombre (p. ej. `<nombre>-2`); no borres, reutilices ni fuerces nada.
4. Ejecuta:

   ```bash
   git worktree add .trees/<nombre>
   ```

   Esto crea también la rama `<nombre>` a partir del commit actual. Si falla, muestra el error y detente: nunca sigas trabajando en el directorio principal.
5. El worktree parte del último commit. Si las instrucciones dependen de archivos sin commitear del directorio principal, léelos desde allí y avisa al usuario.

## 2. Ejecutar las instrucciones

Empieza de inmediato, sin pedir confirmación, con estas reglas:

- Lee, edita y crea archivos solo con rutas absolutas dentro de `.trees/<nombre>/`. Los archivos del directorio principal tienen los mismos nombres: comprueba la ruta antes de cada edición.
- Usa `git -C <ruta-absoluta-del-worktree> ...` para git, y ejecuta cualquier otro comando desde el worktree.
- No modifiques el directorio principal ni otros worktrees.
- Sigue el `CLAUDE.md` del proyecto.
- No hagas commit, push, merge ni elimines el worktree salvo que las instrucciones lo pidan.

## 3. Informar

Al terminar, comprueba con `git -C <worktree> status` que los cambios están en el worktree y con `git status` que el directorio principal sigue como estaba. Después resume:

- Ruta del worktree y nombre de la rama.
- Qué has cambiado y qué has podido verificar.
- Cómo probarlo: abrir `.trees/<nombre>/index.html` en el navegador.
