import { NextResponse } from "next/server";
export async function GET(){return NextResponse.json({error:"Consultez les flux directement dans l’espace Veille."},{status:410});}
export async function POST(){return NextResponse.json({error:"Import automatique désactivé."},{status:410});}
