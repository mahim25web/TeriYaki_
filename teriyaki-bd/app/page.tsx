import { supabase } from "@/lib/supabase";
import HomePage from "@/components/HomePage";

export const revalidate = 60;

export default async function Home() {
  const [itemsResult, categoriesResult] = await Promise.all([
    supabase.from("menu_items").select("*").eq("is_available", true)
      .order("is_popular", { ascending: false }).order("name").limit(100),
    supabase.from("menu_categories").select("id,name").order("sort_order"),
  ]);
  const errors = [
    itemsResult.error && `Menu: ${itemsResult.error.message}`,
    categoriesResult.error && `Categories: ${categoriesResult.error.message}`,
  ].filter(Boolean);

  return (
    <HomePage
      items={itemsResult.data ?? []}
      categories={categoriesResult.data ?? []}
      loadError={errors.join(" · ")}
    />
  );
}
