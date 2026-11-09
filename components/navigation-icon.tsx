const paths: Record<string, string> = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  redaction: "M4 20h4L20 8l-4-4L4 16v4z M14 6l4 4 M3 22h18",
  production: "M4 5h16v14H4z M4 9h16 M8 5l3 4 M14 5l3 4 M10 12l5 3-5 3z",
  antenne: "M4 7h16v13H4z M8 2l4 5 4-5 M8 11h8 M8 15h5",
  digital: "M3 4h18v13H3z M8 21h8 M12 17v4 M7 8h4 M7 12h10",
  mediatheque: "M3 6h7l2 3h9v11H3z M3 6V4h7l2 2",
  collaborateurs: "M15 21v-3a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v3 M8 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-3a4 4 0 0 0-3-3.9 M16 2a4 4 0 0 1 0 8",
  rapports: "M4 3v18h17 M8 16l4-5 4 2 5-8",
  systeme: "M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6",
};
export function NavigationIcon({ name }: { name: string }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.overview} /></svg>;
}
