import "./globals.css";
import Link from "next/link";
import { Playfair_Display, Inter, Hind_Siliguri } from "next/font/google";
import { CartProvider } from "@/lib/cart";
import ConditionalHeader from "@/components/ConditionalHeader";
const s = Playfair_Display({ subsets: ["latin"], variable: "--f-serif" });
const i = Inter({ subsets: ["latin"], variable: "--f-sans" });
const b = Hind_Siliguri({ subsets: ["bengali"], weight: ["400", "600"], variable: "--f-bn" });
export const metadata = {
  title: "TERIYAKI BD (টেরিয়াকি) — Pan-Asian Restaurant, Zigatola Dhaka",
  description: "Authentic Pan-Asian cuisine near Zigatola Bus Stop, Satmasjid Road, Dhaka. Order online with Cash on Delivery.",
  icons: { icon: "/image.png", shortcut: "/image.png", apple: "/image.png" },
  openGraph: { title: "TERIYAKI BD", description: "Pan-Asian restaurant in Zigatola, Dhaka", images: ["/image.png"] },
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en" className={`${s.variable} ${i.variable} ${b.variable}`}><body>
    <CartProvider>
      <ConditionalHeader />
      {children}
    </CartProvider></body></html>);
}
