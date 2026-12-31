Changelog que enseña el launcher. Se lee de aquí, así que cambiarlo no necesita publicar una versión.
Una versión que no esté en esta lista enseña las notas de GitHub. Una versión sin texto no sale.
Lo que va debajo de «## Administración» solo lo ven quienes tienen acceso a administración.

# 1.6.4

## Administración

- **Jugar una copia** solo sale si tienes la instancia sincronizada con tu carpeta. Si no la creaste o sincronizaste, puedes jugar normal.
- Dentro de una copia, el botón grande de **Jugar** es celeste, para que se note que es la copia y no la original.

# 1.6.3

# 1.6.2

# 1.6.1

## Administración

- **El changelog del launcher va aparte del de GitHub.** Lo que cambies desde Administrar instancias solo se ve en el launcher.
- **Ocultar una versión** del changelog, para que no salga en el inicio.
- Lo que pongas debajo del título «Administración» solo lo ve quien tiene acceso a administración.

# 1.6.0

## Novedades

- **Changelog en el inicio.** Arriba a la derecha hay un botón con lo que ha cambiado en las últimas versiones del launcher.

## Arreglos

- Ya no aparece la capa naranja de «Update Cosmetica To V2» en jugadores que no tienen capa.

## Administración

- **Apagar y encender mods sin borrarlos.** Cada mod de Contenido tiene un interruptor. Uno apagado se queda en la carpeta, pero no se carga y los jugadores dejan de tenerlo en la siguiente versión que publiques.
- **Jugar una copia.** La copia de una instancia ya no sale como otra instancia en el inicio ni en la barra lateral: se entra desde la original, con el botón celeste de abajo a la derecha.
- **Editar el changelog** desde Administrar instancias, con el permiso «Editar el changelog».

# 1.5.15

## Novedades

- Se añadió una animación de apertura.

# 1.5.14

# 1.5.13

# 1.5.12

# 1.5.11

# 1.5.10

# 1.5.9

## Mejoras

- Las tarjetas de las instancias son más pequeñas: al entrar se ve completa la primera fila, con el banner, el nombre y los datos.

# 1.5.8

## Novedades

- En **Ajustes → Launcher** hay una barra de **Nivel de zoom**, de 50 a 200, que hace más pequeño o más grande todo el launcher.
- También se cambia con **Ctrl +** y **Ctrl −**, y **Ctrl 0** vuelve al tamaño de siempre (en macOS, con **Cmd**).
- La lista de instancias muestra **3 por fila**.

# 1.5.7

## Administración

- En la descripción y en las novedades de una instancia se puede poner texto en rosa escribiendo `[rosa]texto[/rosa]`. Sale del mismo color que los enlaces.
- Se puede combinar con la negrita: `**[rosa]texto[/rosa]**`.

# 1.5.6

## Administración

- Al poner una instancia privada hay dos opciones: **Privada visible** y **Privada**.
- **Privada** funciona como hasta ahora: solo la ven los nicks con permiso.
- **Privada visible**: todos la ven en el launcher, con su nombre, textos e imágenes. Quien no tiene permiso ve el botón **«No tienes acceso a esta instancia»** en gris y no puede descargarla ni jugarla.

# 1.5.5

## Mejoras

- Al actualizar una instancia solo cambian los ajustes de mods y shaders que trae la versión nueva. Todos los demás se quedan como los tenías.

## Administración

- Si cambias un ajuste y lo publicas, se aplica a todos, aunque el jugador lo hubiera cambiado. Funciona en `config`, en los shaders y en `options.txt`.
- Si publicas por primera vez un archivo de ajustes que el jugador ya tenía, solo cambian los ajustes que trae ese archivo.

# 1.5.4

## Mejoras

- **Tus ajustes se quedan como los dejaste.** Al actualizar una instancia ya no se borran las opciones que cambiaste de shaders, Sodium, Iris y los demás mods.
- Si un shader cambia de versión, tus ajustes pasan al archivo nuevo y el shader sigue elegido.
- Los texture packs que añadiste tú siguen activados después de actualizar.
- «Reparar» respeta esos ajustes. Si quieres volver a los originales, marca **«Restablecer también los ajustes de mods y shaders»**.

## Administración

- **Aviso cuando falla un texture pack.** Si el juego no puede cargar uno, llega al panel con el pack, el archivo que lo provoca y el registro completo.
- **Administrar sin sincronizar.** Ya puedes ver, cambiar y publicar el contenido de cualquier instancia que administres sin descargarla.
- A quien la tiene sincronizada le aparece un aviso con los cambios y elige si los trae a su carpeta.

# 1.5.3

## Mejoras

- Mientras se actualizan los packs dentro del juego, ves cuántos archivos lleva: **«Actualizando Assets 100% | (0/3)»**.

# 1.5.2

## Novedades

- **Packs nuevos sin salir del servidor.** Si cambian los texture packs mientras juegas, los recibes sin salir del juego: sale abajo una barra blanca y, al llenarse, se recargan las texturas.

## Administración

- Si en una versión solo cambiaron packs, ya no sale el botón **Actualizar** en la instancia.
- El launcher añade solo el **mod ViciontRP** a las instancias Fabric o Quilt que usan el plugin.
- El plugin puede pedir que solo se entre **con el launcher**.
- En **Contenido → Pack del servidor de Minecraft** se pueden marcar **varios packs** (hasta 8) para quien entra sin el launcher.

# 1.5.1

## Mejoras

- El launcher ya **no se cierra** si Windows no deja abrir el instalador de la actualización. Avisa de lo que pasó y deja **Reintentar** o **Ir a la descarga**.
- Si una actualización no se termina de instalar, al volver a abrir el launcher sale un aviso con el enlace a la descarga.

## Administración

- Cada fallo al instalar una actualización llega al panel con el motivo.

# 1.5.0

## Administración

- **Pack del servidor de Minecraft.** En **Administrar instancias → Contenido** eliges qué resource pack de la instancia usa tu servidor.
- Con el plugin [ViciontRP](https://github.com/CrissyjuanxD/ViciontRP/releases/latest), quien entra **sin el launcher** recibe ese pack. A quien juega **desde el launcher con la instancia al día** no se le pregunta nada.
- Desde el mismo apartado creas la **clave del plugin** que se pone en su `config.yml`.

# 1.4.0

## Arreglos

- Al entrar en una instancia ya no se ve el fondo negro mientras se descarga su imagen: se ve el fondo animado hasta que está lista.

## Administración

- **Contenido va mucho más rápido** con muchos mods y configs, y los grupos se pliegan pulsando su título.
- **Botón «Actualización»** al lado de cada mod, resource pack o shader con una versión más nueva en Modrinth. Nada se actualiza solo.
- **Historial de versiones**: pulsa el nombre de un mod para ver todas sus versiones y usar la que quieras.
