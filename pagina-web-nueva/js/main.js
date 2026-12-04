if (location.protocol === "file:") {
  const fuente = document.createElement("link");
  fuente.rel = "stylesheet";
  fuente.href = "assets/fonts/inter-local.css";
  document.head.append(fuente);
}

const DEMO = {
  hoy: {
    pregunta: "Facturas de hoy",
    claves: ["hoy", "dia"],
    resumen: "Hoy se recibieron 4 facturas por un total de $48,730.50 MXN.",
    filas: [
      ["Comercializadora Delta (demo)", "$18,420.00"],
      ["Servicios Norte (demo)", "$12,960.00"],
      ["Logística Altamar (demo)", "$9,850.50"],
      ["Papelería Central (demo)", "$7,500.00"]
    ]
  },
  rfc: {
    pregunta: "Facturas por RFC",
    claves: ["rfc"],
    resumen: "RFC de ejemplo DEMO900101AB1: 3 facturas este mes por $27,315.80 MXN.",
    filas: [
      ["F-1043 · 02 nov", "$12,500.00"],
      ["F-1057 · 14 nov", "$8,915.80"],
      ["F-1071 · 27 nov", "$5,900.00"]
    ]
  },
  conciliar: {
    pregunta: "Sin conciliar",
    claves: ["conciliar", "conciliad", "pendiente"],
    resumen: "3 movimientos bancarios no tienen factura relacionada ($15,422.40 MXN).",
    filas: [
      ["28 nov · Transferencia SPEI", "$9,860.00"],
      ["25 nov · Pago con tarjeta", "$4,312.40"],
      ["21 nov · Cargo domiciliado", "$1,250.00"]
    ]
  }
};

const NO_RECONOCIDA = "Esta demo solo admite las consultas disponibles: Facturas de hoy, Facturas por RFC y Sin conciliar.";

const form = document.getElementById("chat-form");
const input = document.getElementById("chat-input");
const log = document.getElementById("chat-log");
const chips = document.querySelector(".chips");
let ocupado = false;
const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
const espera = reducido ? 250 : 900;

const normalizar = (texto) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const buscar = (texto) => {
  const t = normalizar(texto);
  return Object.values(DEMO).find((d) => d.claves.some((c) => t.includes(c)));
};

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

const respuesta = (dato) => {
  const msg = el("div", "msg msg--ai");
  const head = el("p", "msg__head", "Serbell AI");
  msg.append(head);
  if (!dato) {
    msg.append(el("p", "msg", NO_RECONOCIDA));
    return msg;
  }
  head.append(el("span", "msg__tag", "Datos de demostración"));
  msg.append(el("p", "msg", dato.resumen));
  const rows = el("ul", "msg__rows");
  for (const [concepto, monto] of dato.filas) {
    const li = el("li");
    li.append(el("span", "", concepto), el("span", "", monto));
    rows.append(li);
  }
  msg.append(rows);
  return msg;
};

const consultar = (pregunta, dato) => {
  if (ocupado) return;
  ocupado = true;
  log.hidden = false;
  log.setAttribute("aria-busy", "true");
  const typing = el("div", "typing");
  typing.setAttribute("role", "img");
  typing.setAttribute("aria-label", "Procesando consulta");
  typing.append(el("i"), el("i"), el("i"));
  log.replaceChildren(el("p", "msg msg--user", pregunta), typing);

  setTimeout(() => {
    typing.replaceWith(respuesta(dato));
    log.removeAttribute("aria-busy");
    ocupado = false;
    chips.scrollIntoView({ block: "nearest", behavior: reducido ? "auto" : "smooth" });
  }, espera);
};

if (form) form.addEventListener("submit", (e) => {
  e.preventDefault();
  const texto = input.value.trim();
  if (!texto) return input.focus();
  if (ocupado) return;
  input.value = "";
  consultar(texto, buscar(texto));
});

if (chips) chips.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const dato = DEMO[chip.dataset.consulta];
    consultar(dato.pregunta, dato);
  });
});

document.querySelectorAll("[data-destino-pendiente]").forEach((a) => {
  a.addEventListener("click", (e) => e.preventDefault());
});

if ("IntersectionObserver" in window && !reducido) {
  document.documentElement.classList.add("reveal");
  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      entrada.target.classList.add("is-visible");
      observador.unobserve(entrada.target);
    }
  }, { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll("[data-reveal]").forEach((item) => observador.observe(item));
}
