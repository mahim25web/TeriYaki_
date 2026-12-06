"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function ConditionalHeader() {
  const pathname = usePathname();
  if (pathname === "/" || pathname?.startsWith("/admin")) return null;

  return (
    <header className="flex items-center justify-between px-5 py-4 bg-ink text-cream">
      <Link href="/" className="flex items-center gap-2" aria-label="TeriYaki BD home">
        <img src="/image.png" alt="" className="size-9 rounded-lg object-cover" />
        <span className="font-serif text-xl tracking-widest">TERIYAKI <span className="text-red">BD</span></span>
      </Link>
      <nav className="flex gap-5 text-sm"><Link href="/menu">Menu</Link><Link href="/checkout">Cart</Link></nav>
    </header>
  );
}
