import { NextResponse } from "next/server";
// Collection is now client-side and on demand. Historical data is retained.
export async function GET(){return NextResponse.json({error:"Collecte automatique désactivée."},{status:410});}
