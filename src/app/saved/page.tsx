import { getCafes } from "@/lib/cafes";
import { encodeRow } from "@/lib/counter-rows";
import SavedClient from "./SavedClient";

// Cached like /explore. Which cafes are saved is only known in the browser, so
// the page ships every cafe as a compact row and the list picks its own.
export const revalidate = 300;

export const metadata = { title: "Saved cafes — Needle Space" };

export default async function SavedPage() {
  const cafes = await getCafes();
  const photoBase = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/cafe-photos/`;
  return <SavedClient rows={cafes.map(c => encodeRow(c, photoBase))} photoBase={photoBase} />;
}
