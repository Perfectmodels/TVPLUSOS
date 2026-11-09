export function isDigitalContributor(role: string | null, roles: string[]) {
  return role !== "admin" && roles.includes("community_manager") && !roles.some((item) => ["directeur_information", "redacteur_en_chef", "chef_edition"].includes(item));
}
