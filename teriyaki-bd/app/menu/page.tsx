import { supabase } from "@/lib/supabase";
import MenuClient from "@/components/MenuClient";
export const revalidate = 60;
export default async function Menu() {
  const [c, m] = await Promise.all([
    supabase.from("menu_categories").select("*").order("sort_order"),
    supabase.from("menu_items").select("*").eq("is_available", true).order("name")]);
  if (c.error || m.error) {
    return (
      <main className="max-w-6xl mx-auto px-4 py-12">
        <h1 className="font-serif text-3xl">Our Menu</h1>
        <p className="mt-4">The menu is temporarily unavailable. Please try again shortly.</p>
      </main>
    );
  }
  return <MenuClient cats={c.data ?? []} items={m.data ?? []} />;
}
