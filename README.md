# Temazos

Juego de fiesta musical inspirado en la mecánica de «línea del tiempo»: suena una canción, tu equipo decide en qué punto de su línea cronológica va y, si acierta, se queda la carta. Gana quien reúna primero las cartas objetivo.

PWA instalable, sin registro y sin backend propio. Funciona en móvil y portátil.

## Funcionalidades

- **Flujo guiado en 4 pasos**: cómo jugáis (un dispositivo «maestro» o cada equipo con su móvil), modo, jugadores y música.
- **Modos oficiales**:
  - *Original*: basta con colocar bien la carta; acertar artista y título da una ficha (2 iniciales, máx. 5).
  - *Pro*: colocar + decir artista y título (5 fichas, no se ganan más).
  - *Experto*: colocar + artista + título + año exacto, que se introduce antes de revelar (3 fichas).
  - *Cooperativo*: todos en un equipo, cada fallo cuesta una ficha; meta antes de quedarse sin fichas (5).
  Artista y título se dicen en voz alta y el dispositivo principal marca si se acertaron.
- **Equipos o individual**: hasta 8 equipos, con nombre, color y jugadores.
- **Salas online**: el anfitrión abre una sala (código de 4 caracteres + QR). Cada equipo coloca y desafía desde su móvil; la música suena en el anfitrión (conectarlo al altavoz).
- **Personalización de la partida**: rango de años/décadas, estilos (16 géneros), países (30, con atajos: España, Hispano, Latinoamérica, Anglo, Europa), cartas para ganar, fichas iniciales, tiempo por turno, margen de años (modo fácil) y desafíos on/off.
- **Fichas**: saltar canción (1), desafiar «¡Temazo!» (1) y comprar carta (3).
- **Contador de canciones**: al elegir la música se ve cuántas canciones entran con los filtros actuales, cuántas aportaría cada década, estilo y país, y cuántas no han sonado todavía.
- **Sin repeticiones entre partidas**: el dispositivo principal recuerda qué canciones han sonado y las siguientes partidas empiezan por las que aún no han salido. Se puede reiniciar con «Olvidar las ya jugadas».
- **Mis canciones**: importa tu propia lista (`Título;Artista;Año;géneros;países`) y juega solo con ella o mezclada con el catálogo.
- **Robustez**: si el anfitrión recarga la página, la partida y la sala se recuperan con el mismo código; los móviles se reconectan solos.

## Canciones

Todas las canciones del catálogo están en [`src/data/canciones.csv`](src/data/canciones.csv), una por línea, separadas por `;`:

```
Título;Artista;Año;Géneros;Países
Bohemian Rhapsody;Queen;1975;rock;GB
```

- **Año**: primera publicación de la versión que suena (álbum o single, lo que salga antes).
- **Géneros** y **países**: una o varias claves separadas por comas, de [`src/data/taxonomy.ts`](src/data/taxonomy.ts) (`pop`, `rock`, `urbano`...; `ES`, `US`, `GB`...).
- Se abre directamente con Excel, LibreOffice o Google Sheets para contar, ordenar o filtrar.
- Para añadir canciones basta con añadir líneas al CSV. `npm test` comprueba que no haya duplicados y que géneros, países y años sean válidos.

El audio no está en el repositorio: al sonar cada carta se busca la vista previa de 30 s en iTunes (y en Deezer si falla) por título y artista.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # motor de juego + validación del catálogo
npm run build    # build de producción en dist/
```

## Despliegue (GitHub Pages)

El workflow `.github/workflows/deploy.yml` publica en cada push a `main`. Hay que activarlo una vez en **Settings → Pages → Source: GitHub Actions**. La app queda en `https://<usuario>.github.io/<repo>/`. Se necesita HTTPS para instalar la PWA y para WebRTC.

## Arquitectura

| Pieza | Dónde | Notas |
| --- | --- | --- |
| Motor de reglas | `src/game/engine.ts` | Reducer puro, determinista y testeado. El anfitrión es la única fuente de verdad. |
| Catálogo | `src/data/canciones.csv` + `catalog.ts` | 1578 canciones curadas (1954–2025). Año = primera publicación de la versión que suena. |
| Audio | `src/audio/preview.ts` | Vistas previas de 30 s vía iTunes Search API (JSONP), con Deezer de respaldo. No se aloja audio. |
| Multijugador | `src/net/session.ts` | WebRTC P2P con PeerJS. Los invitados envían intenciones; el anfitrión valida permisos (`canPerform`) y difunde el estado, ocultando la carta en juego (`redactForGuests`). |
| Anfitrión | `src/host/useHostGame.ts` | Estado persistido en `localStorage`. |

### Servidor de señalización propio (opcional)

Por defecto se usa el servidor público gratuito de PeerJS. Para producción conviene uno propio (`npx peerjs --port 9000`) y configurar en el build:

```
VITE_PEER_HOST=peer.midominio.com
VITE_PEER_PORT=443
VITE_PEER_PATH=/
```

## Limitaciones conocidas

- Requiere internet para el audio. Si una canción no tiene vista previa, se puede cambiar gratis.
- Las vistas previas de iTunes/Deezer están pensadas para uso promocional; para un lanzamiento comercial habría que revisar sus términos o integrar Spotify/Apple Music con la cuenta del usuario.
- «Hitster» es marca registrada de Jumbo; por eso la app se llama Temazos.
