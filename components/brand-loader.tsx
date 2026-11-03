import Image from "next/image";

export function BrandLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-navy p-6 text-white"
    >
      <div className="flex flex-col items-center text-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-2 animate-spin rounded-full border-2 border-white/10 border-t-blue-400"
          />
          <Image
            src="/logo-tvplus.png"
            alt=""
            width={100}
            height={105}
            priority
            className="h-24 w-24 object-contain"
          />
        </div>
        <p className="mt-5 text-sm font-semibold tracking-wide text-white">
          Préparation de votre espace
        </p>
        <span className="sr-only">Chargement en cours</span>
      </div>
    </div>
  );
}
