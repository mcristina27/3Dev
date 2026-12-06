import type { Metadata } from "next";
import Link from "next/link";
import { Caveat } from "next/font/google";
import { AtSign } from "lucide-react";
import { Navbar3Dev } from "@/components/ui/navbar-3dev";
import Footer from "@/components/layout/Footer";
import { ALL_PRODUCTS, type Product } from "@/data/products";
import { CATALOG_CUTOUTS } from "@/data/catalogCutouts";

const script = Caveat({ subsets: ["latin"], weight: ["700"], display: "swap" });

export const metadata: Metadata = {
  title: "Catálogo de precios - 3Dev Labs",
  description: "Lista resumida de productos 3Dev Labs con sus precios en soles.",
};

/* Secciones del catálogo (en este orden) */
const SECTIONS: { title: string; categories: string[] }[] = [
  { title: "Clickers",        categories: ["clickers"] },
  { title: "Llaveros",        categories: ["accesorios"] },
  { title: "Piezas y deco",   categories: ["decoracion"] },
  { title: "Oficina y hogar", categories: ["oficina", "hogar"] },
];

/* Inclinación de cada sticker (se repite) */
const TILTS = [-3, 2, -1.5, 3, -2.5, 1.5];

/* Contorno "sticker": amarillo grueso + sombra dura negra */
const STICKER_FILTER = [
  "drop-shadow(3px 0 0 #FFE500)",
  "drop-shadow(-3px 0 0 #FFE500)",
  "drop-shadow(0 3px 0 #FFE500)",
  "drop-shadow(0 -3px 0 #FFE500)",
  "drop-shadow(2px 2px 0 #FFE500)",
  "drop-shadow(-2px -2px 0 #FFE500)",
  "drop-shadow(2px -2px 0 #FFE500)",
  "drop-shadow(-2px 2px 0 #FFE500)",
  "drop-shadow(0 0 1px #0A0A0A)",
  "drop-shadow(5px 7px 0 rgba(10,10,10,0.9))",
].join(" ");

function Item({ p, tilt }: { p: Product; tilt: number }) {
  return (
    <li className="flex flex-col items-center">
      {/* Nombre + precio chiquito al lado */}
      <p className="mb-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[13px] sm:text-sm font-bold leading-tight text-[#0A0A0A]">
        <span>{p.name}</span>
        <span
          className="whitespace-nowrap rounded-full px-2 py-[1px] text-xs font-black"
          style={{ background: "#FFE500", border: "2px solid #0A0A0A" }}
        >
          S/ {p.price}
        </span>
      </p>

      {/* Sticker */}
      <div
        className="flex h-44 w-full items-center justify-center sm:h-56"
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        <div className="inline-flex max-h-[88%] max-w-[88%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={CATALOG_CUTOUTS[p.id]}
            alt={p.name}
            loading="lazy"
            className="max-h-full max-w-full object-contain"
            style={{ filter: STICKER_FILTER }}
          />
        </div>
      </div>
    </li>
  );
}

export default function ListaDePreciosPage() {
  const products = ALL_PRODUCTS.filter(
    (p) => CATALOG_CUTOUTS[p.id] && typeof p.price === "number"
  );

  return (
    <div className="min-h-screen" style={{ background: "#FFF6D6" }}>
      <Navbar3Dev />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-24 sm:px-6">
        {/* Franja superior */}
        <div className="border-b-2 border-[#0A0A0A] pb-2">
          <p className="flex justify-between text-[10px] sm:text-sm font-bold uppercase text-[#0A0A0A]">
            {["Hecho", "en", "3D", "por", "devs", "para", "devs"].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </p>
        </div>

        {/* Título */}
        <header className="relative mt-6 text-center">
          <h1
            className="text-[16vw] sm:text-[11rem] font-black uppercase leading-[0.85] tracking-tighter"
            style={{ color: "#FFE500", WebkitTextStroke: "3px #0A0A0A" }}
          >
            Catálogo
          </h1>
          <p
            className={`${script.className} -mt-4 sm:-mt-10 -rotate-3 text-5xl sm:text-7xl`}
            style={{ color: "#2B3FD6" }}
          >
            Lista de precios
          </p>
        </header>

        {/* Secciones */}
        {SECTIONS.map((s) => {
          const items = products.filter((p) => s.categories.includes(p.category));
          if (items.length === 0) return null;
          return (
            <section key={s.title} className="mt-14">
              <h2 className="mb-8 flex items-center gap-3 text-lg sm:text-xl font-black uppercase tracking-widest text-[#0A0A0A]">
                {s.title}
                <span className="h-[2px] flex-1 bg-[#0A0A0A]" />
              </h2>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 lg:grid-cols-4">
                {items.map((p, i) => (
                  <Item key={p.id} p={p} tilt={TILTS[i % TILTS.length]} />
                ))}
              </ul>
            </section>
          );
        })}

        {/* Franja inferior */}
        <div className="mt-16 border-t-2 border-[#0A0A0A] pt-3">
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold uppercase text-[#0A0A0A]">
            <span>Pedidos por instagram</span>
            <a
              href="https://www.instagram.com/3dev_labs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-[#0A0A0A] px-4 py-1.5 text-[#FFE500]"
            >
              <AtSign size={14} />
              3dev_labs
            </a>
            <Link href="/catalogo" className="underline underline-offset-4">
              Ver tienda completa
            </Link>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
