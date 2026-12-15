"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { GUEST_STAGES, type GuestStation } from "@/lib/production";

type Detector = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};
type DetectorConstructor = new (options?: { formats: string[] }) => Detector;
type ScanResult = { id: string; name: string; stage: string; alreadyScanned: boolean };

const STATION_LABEL: Record<GuestStation, string> = {
  accueil: "Accueil",
  maquillage: "Maquillage",
  plateau: "Plateau",
};

const STATION_FLOW: Record<GuestStation, string[]> = {
  accueil: ["En chemin", "Accueil"],
  maquillage: ["Accueil", "Maquillage 1/2", "Maquillage 2/2"],
  plateau: ["Prêt plateau", "Sur plateau"],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function GuestScanner({ station,onScanned }: { station: GuestStation;onScanned?:()=>void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanningRef = useRef(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  const submitToken = useCallback(
    async (token: string) => {
      if (!token.trim() || scanningRef.current) return;
      scanningRef.current = true;
      setScanning(true);
      setError(null);
      try {
        const payload = await authenticatedRequest("/api/production/scan", {
          method: "POST",
          body: JSON.stringify({ token: token.trim(), station }),
        });
        const guest = isRecord(payload) ? payload.guest : null;
        const alreadyScanned = isRecord(payload) && typeof payload.alreadyScanned === "boolean"
          ? payload.alreadyScanned
          : null;
        if (
          !isRecord(guest) ||
          typeof guest.id !== "string" ||
          typeof guest.name !== "string" ||
          typeof guest.stage !== "string" ||
          alreadyScanned === null
        ) {
          throw new Error("Le serveur n’a pas confirmé le scan.");
        }
        setResult({ id: guest.id, name: guest.name, stage: guest.stage, alreadyScanned });
        onScanned?.();setManualToken("");
        setCameraOn(false);
      } catch (scanError) {
        setError(scanError instanceof Error ? scanError.message : "Impossible de valider le QR Code.");
      } finally {
        scanningRef.current = false;
        setScanning(false);
      }
    },
    [station,onScanned],
  );

  useEffect(() => {
    if (!cameraOn) return;
    const DetectorApi = (
      globalThis as typeof globalThis & { BarcodeDetector?: DetectorConstructor }
    ).BarcodeDetector;
    if (!DetectorApi) {
      setError("La lecture caméra n’est pas prise en charge par ce navigateur. Utilisez le champ manuel.");
      setCameraOn(false);
      return;
    }

    let active = true;
    let stream: MediaStream | null = null;
    let frame = 0;
    let detecting = false;
    const detector = new DetectorApi({ formats: ["qr_code"] });

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!active || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const detectFrame = async () => {
          if (!active || !videoRef.current) return;
          if (!detecting) {
            detecting = true;
            try {
              const codes = await detector.detect(videoRef.current);
              const token = codes.find((code) => code.rawValue)?.rawValue;
              if (token) await submitToken(token);
            } catch {
              if (active) setError("La lecture du QR Code a échoué. Réessayez ou saisissez le code manuellement.");
            } finally {
              detecting = false;
            }
          }
          if (active) frame = requestAnimationFrame(detectFrame);
        };
        frame = requestAnimationFrame(detectFrame);
      } catch (cameraError) {
        if (active) {
          setError(
            cameraError instanceof Error
              ? `Impossible d’ouvrir la caméra : ${cameraError.message}`
              : "Impossible d’ouvrir la caméra.",
          );
          setCameraOn(false);
        }
      }
    };
    void startCamera();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [cameraOn, submitToken]);

  return (
    <>
      <PageHeader
        eyebrow="Parcours invité · poste de contrôle"
        title={`Scanner · ${STATION_LABEL[station]}`}
        description="Le scan authentifié fait avancer l’étape de manière atomique et vérifie le poste autorisé."
      />
      <main className="mx-auto max-w-3xl space-y-5 p-5 md:p-8">
        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
        <section className="rounded-card border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <div className="mx-auto max-w-xl text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-3xl text-blue-800" aria-hidden="true">
              ▦
            </div>
            <h2 className="mt-4 text-2xl font-black text-navy">Scanner le QR individuel</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Poste actif : <strong>{STATION_LABEL[station]}</strong>. Le QR ne peut valider que la prochaine étape attendue.
            </p>
            <div aria-label={`Étapes du poste ${STATION_LABEL[station]}`} className="mt-4 flex flex-wrap justify-center gap-2">
              {STATION_FLOW[station].map((step, index) => <span key={step} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-600">{index + 1}. {step}</span>)}
            </div>
            {cameraOn && (
              <video
                ref={videoRef}
                muted
                playsInline
                className="mx-auto mt-5 aspect-video w-full rounded-xl bg-slate-950 object-cover"
                aria-label="Caméra de lecture QR"
              />
            )}
            <button
              type="button"
              disabled={scanning}
              onClick={() => {
                setError(null);
                setCameraOn((current) => !current);
              }}
              className="mt-5 rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {cameraOn ? "Arrêter la caméra" : "Ouvrir la caméra"}
            </button>
          </div>
          <div className="mx-auto my-6 flex max-w-xl items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            OU
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitToken(manualToken);
            }}
            className="mx-auto flex max-w-xl flex-col gap-3 sm:flex-row"
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">Saisir le contenu du QR Code</span>
              <input
                required
                value={manualToken}
                onChange={(event) => setManualToken(event.target.value)}
                placeholder="Coller le code QR signé"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={scanning || !manualToken.trim()}
              className="rounded-xl bg-accent px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
            >
              {scanning ? "Validation…" : "Valider le scan"}
            </button>
          </form>
        </section>
        {result && (
          <section role="status" className="rounded-card border border-emerald-200 bg-emerald-50 p-6 shadow-sm">
            <div className="text-sm font-semibold text-emerald-800">
              {result.alreadyScanned ? "Ce passage avait déjà été enregistré" : "Passage enregistré"}
            </div>
            <h2 className="mt-1 text-xl font-black text-navy">{result.name}</h2>
              <p className="mt-1 text-sm text-slate-700">
                Progression : <strong>{GUEST_STAGES.find((stage) => stage.value === result.stage)?.label ?? result.stage}</strong>
              </p>
              <p className="mt-2 text-xs text-emerald-800">Le QR reste utilisable pour les prochaines étapes jusqu’à son expiration ou sa régénération. Chaque passage n’est enregistré qu’une seule fois.</p>
          </section>
        )}
      </main>
    </>
  );
}
