const raiz = document.documentElement;
const conMovimiento = matchMedia('(prefers-reduced-motion: no-preference)');

function recordar(clave, valor) {
  try { localStorage.setItem(clave, valor); } catch {}
}

/* portada */

// Donde no hay animation-timeline el nombre se queda quieto con sticky, pero sticky no sabe
// a qué altura empieza: sin este número el nombre sube hasta la barra antes de esperar al cerro.
const nombre = document.querySelector('.nombre');

function fijarNombre() {
  nombre.style.position = 'static'; // ya pegado, daría la altura de ahora y no la suya
  const altura = nombre.getBoundingClientRect().top + scrollY;
  nombre.style.position = '';
  nombre.style.top = altura + 'px';
}

if (!CSS.supports('animation-timeline: scroll()')) {
  new ResizeObserver(fijarNombre).observe(document.querySelector('.portada'));
}

/* día y noche; ponerHora() y lo demás que hace falta antes de pintar está en el <head> */

const boton = document.querySelector('.hora');
const monte = document.querySelector('.monte');
const encabezado = document.querySelector('.encabezado');

// en una pantalla baja la ciudad queda fuera: sus luces esperan a que se vea
const luces = new IntersectionObserver((entradas) => {
  for (const { isIntersecting, target } of entradas) {
    if (isIntersecting) target.classList.add('se-enciende');
  }
}, { threshold: 0.6 });

function quitarCiudad() {
  monte.querySelector('.ciudad-apagada')?.remove();
}

function terminarCambio() {
  delete raiz.dataset.cambio;
  document.querySelectorAll('.antes').forEach((copia) => copia.remove());

  const ciudad = monte.querySelector('.ciudad-apagada');
  if (ciudad) luces.observe(ciudad);
}

async function cambiarHora() {
  if (boton.ariaBusy === 'true') return;
  boton.classList.add('usada');
  const antes = raiz.dataset.hora;
  const hora = antes === 'noche' ? 'dia' : 'noche';

  const foto = monte.querySelector('.cerro-foto').cloneNode(true);
  deNoche(hora === 'noche', foto);
  let ciudad = null;
  if (hora === 'noche' && conMovimiento.matches) {
    ciudad = document.importNode(monte.querySelector('template').content.firstElementChild, true);
    ciudad.addEventListener('animationend', quitarCiudad);
  }
  boton.ariaBusy = 'true';
  await Promise.allSettled([foto, ciudad].map((p) => p?.querySelector('img').decode()));
  boton.ariaBusy = 'false';

  // la que coincide con el sistema no se guarda, para seguirlo si cambia
  recordar('hora', hora === horaDelSistema() ? '' : hora);

  terminarCambio(); // por si se volvió a oprimir a la mitad
  quitarCiudad();
  const copias = conMovimiento.matches ? copiarLoQueSeVe() : [];
  const fotoDeAntes = monte.querySelector('.cerro-foto');
  fotoDeAntes.replaceWith(foto);
  ponerHora(hora);
  if (!copias.length) return;

  raiz.dataset.cambio = hora;
  if (ciudad) monte.append(ciudad);
  for (const [lugar, copia] of [...copias, [monte, fotoDeAntes]]) {
    copia.classList.add('antes');
    copia.dataset.hora = antes;
    copia.inert = true;
    lugar.append(copia);
  }
}

// La página cambia de hora de un golpe. Lo que se ve cambiar es una copia de cómo estaba, que
// queda encima y se borra por franjas; va dentro de cada sección para desplazarse con ella.
function copiarLoQueSeVe() {
  const copias = [], alto = innerHeight + scrollY;

  for (const parte of document.querySelectorAll('.encabezado, main > section')) {
    if (parte.getBoundingClientRect().top > innerHeight) break;

    const copia = parte.cloneNode(true);
    // con el mismo name, los radios de la copia le quitarían la marca a los de verdad
    for (const radio of copia.querySelectorAll('[name]')) radio.removeAttribute('name');
    // las franjas son una sola imagen, del borde de abajo de la pantalla al inicio de la página
    copia.style.maskSize = `100% ${alto}px`;
    copia.style.maskPosition = tramo(parte);
    copias.push([parte, copia]);
  }
  return copias;
}

const tramo = (parte) => `0 ${-parte.getBoundingClientRect().top - scrollY}px`;

// las franjas se desplazan con la página, pero el menú no: le va tocando otro tramo
function alinearMenu() {
  const copia = encabezado.querySelector('.antes');
  if (!copia) return;
  copia.style.maskPosition = tramo(encabezado);
}

// Mientras sube, el astro se mueve entre que se oprime y se suelta, y el clic le toca a lo que
// quedó en su lugar. Cuenta si empezó en el astro y se soltó cerca de donde se oprimió.
let oprimido = null;

function esDelAstro(clic) {
  if (boton.contains(clic.target)) return true;
  if (!raiz.dataset.cambio || !oprimido) return false;

  const lejos = Math.hypot(clic.x - oprimido.x, clic.y - oprimido.y);
  return lejos < boton.offsetWidth / 2;
}

if (hayNoche) {
  document.fonts.load('900 1em Archivo').then((fuentes) => { boton.hidden = !fuentes.length; });
  document.addEventListener('pointerdown', (e) => {
    oprimido = boton.contains(e.target) ? e : null;
  });
  document.addEventListener('click', (e) => {
    if (esDelAstro(e)) cambiarHora();
  });
  boton.addEventListener('animationend', terminarCambio); // el astro es lo último en llegar
}

oscuro.addEventListener('change', () => {
  if (recordado('hora')) return;
  terminarCambio();
  quitarCiudad();
  ponerHora(horaDelSistema());
});

/* menú: la sección actual es la última que ya pasó de media pantalla */

const enlaces = [...document.querySelectorAll('.secciones a')];
const secciones = enlaces.map((a) => document.querySelector(a.hash));

function marcarSeccion() {
  const alFinal = scrollY + innerHeight >= raiz.scrollHeight - 2;
  const actual = alFinal ? secciones.at(-1)
    : secciones.findLast((s) => s.getBoundingClientRect().top <= innerHeight / 2);
  enlaces.forEach((a, i) => { a.ariaCurrent = secciones[i] === actual ? 'true' : null; });
}

addEventListener('scroll', () => {
  marcarSeccion();
  alinearMenu(); // al final: cambia un estilo, y medir después obligaría a recalcular
}, { passive: true });
addEventListener('resize', marcarSeccion);
marcarSeccion();

/* experiencia: al cambiar de columna los renglones cambian de alto, y el primero que tenga
   el título a la vista se queda donde estaba */

const vista = document.querySelector('.vista');
const renglones = [...document.querySelectorAll('.empresa, .puesto > .entrada, .sistemas tbody tr, .puesto-aparte')];

vista.addEventListener('change', ({ target }) => {
  const tope = vista.getBoundingClientRect().bottom;
  const arriba = (r) => r.getBoundingClientRect().top;

  // el aviso llega con la columna ya cambiada: se vuelve a la anterior solo para medir
  vista.querySelector('input:not(:checked)').checked = true;
  const renglon = renglones.find((r) => arriba(r) >= tope && arriba(r) < innerHeight)
    ?? renglones.find((r) => r.getBoundingClientRect().bottom > tope);
  const antes = renglon && Math.max(arriba(renglon), tope);
  target.checked = true;

  if (renglon) scrollBy(0, arriba(renglon) - antes);
});

/* QuijoTTY: un <img> por página en el <template>, todos con el mismo recorte; si no, el título y
   el renglón de abajo brincan al pasar */

const lector = document.querySelector('.captura');
const marco = lector.querySelector('.captura-marco');
const columna = lector.querySelector('.captura-columna');
const paginas = [columna.querySelector('img'), ...columna.querySelector('template').content.children];
const [anterior, siguiente] = lector.querySelectorAll('button');
let pagina = 0;

function abrir(n) {
  pagina = n;
  columna.replaceChildren(paginas[n]);
  marco.scrollLeft = 0;
  lector.querySelector('output').value = `${n + 1} de ${paginas.length}`;
  anterior.ariaDisabled = n === 0;
  siguiente.ariaDisabled = n === paginas.length - 1;

  if (paginas[n].complete) pedirSiguiente();
  else paginas[n].onload = pedirSiguiente;
}

// solo la que sigue, y ya que se vio la actual
function pedirSiguiente() {
  const sigue = paginas[pagina + 1];
  if (!sigue) return;
  sigue.loading = 'eager';
  document.adoptNode(sigue); // mientras es del <template>, el navegador no la pide
}

function pasar(cuantas) {
  if (!paginas[pagina + cuantas]) return;
  abrir(pagina + cuantas);
  recordar('pagina', pagina);
}

anterior.addEventListener('click', () => pasar(-1));
siguiente.addEventListener('click', () => pasar(1));
marco.addEventListener('click', ({ clientX }) => {
  const { left, width } = marco.getBoundingClientRect();
  pasar(clientX < left + width / 3 ? -1 : 1);
});

document.addEventListener('keydown', (e) => {
  const lado = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!lado || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (!lector.matches(':hover, :focus-within')) return;
  e.preventDefault();

  // donde la captura no cabe a lo ancho, primero la recorren y en la orilla pasan de página
  const tope = lado > 0 ? marco.scrollWidth - marco.clientWidth : 0;
  if (Math.abs(tope - marco.scrollLeft) > 1) marco.scrollBy(lado * marco.clientWidth * 0.9, 0);
  else pasar(lado);
});

const guardada = Number(recordado('pagina'));
abrir(paginas[guardada] ? guardada : 0);
lector.querySelector('.paginas').hidden = false;
