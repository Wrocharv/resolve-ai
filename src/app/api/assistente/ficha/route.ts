import { connection } from "next/server";
import { emitirFicha } from "@/lib/ai/protecao";

/** Ficha assinada com a hora em que a tela abriu. Sem ela (ou cedo demais), o assistente não responde. */
export async function GET() {
  await connection();
  return Response.json({ ficha: emitirFicha() }, { headers: { "Cache-Control": "no-store" } });
}
