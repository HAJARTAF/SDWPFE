/**
 * Sync RAPPORT_SDW.md from extracted docx text with current product data.
 * Run: node sync_rapport.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(__dirname, "_extracted.txt");
const out = path.join(__dirname, "RAPPORT_SDW.md");

if (!fs.existsSync(src)) {
  console.error("Missing _extracted.txt — unzip RAPPORT_SDW.docx first.");
  process.exit(1);
}

let text = fs.readFileSync(src, "utf8");

const replacements = [
  [/Custom\/Design/g, "Custom Workspace"],
  [/Custom \/ Design/g, "Custom Workspace"],
  [
    /E\. Secteur Custom Workspace[\s\S]*?Référence technique :backend\/src\/routes\/customProductivityRoutes\.js, design\*\.js\./,
    `E. Secteur Custom Workspace

Kanban projets et tâches personnelles.

Roadmap workspace partagée (modèle Roadmap).

Gestion documentaire, calendrier, équipe et messagerie.

Référence technique : backend/src/routes/workspaceRoutes.js, backend/src/routes/roadmapRoutes.js, frontend/src/modules/sectors/registry.ts.`,
  ],
  [
    /Agences créatives gérant des projets design et marketing\./,
    "Organisations souhaitant un workspace flexible (projets, tâches, roadmap).",
  ],
  [
    /Gestion de projet agile[\s\S]*?Projets, sprints, tâches, bugs, roadmap/,
    "Gestion de projet agile\n\nProjets, tâches, bugs, roadmap (synchronisation tâches ↔ roadmap)",
  ],
  [
    /Automatiser le calcul de KPIs à partir des données opérationnelles \(tâches, sprints, roadmap, bugs\)\./,
    "Automatiser le calcul de KPIs à partir des données opérationnelles (tâches, roadmap, bugs).",
  ],
  [
    /Sprints avec tableau Kanban et vélocité\./,
    "Board Kanban des tâches (To do / In progress / Finished) avec synchronisation automatique vers la roadmap projet.",
  ],
  [
    /KPIs \(MRR, vélocité sprint, progression tâches, etc\.\)\./,
    "KPIs (MRR, progression des tâches, bugs ouverts, etc.).",
  ],
  [
    /Messagerie liée au projet \(participants = équipe \+ leaders\)\./,
    "Messagerie : canal General (workspace) + chat d'équipe dédié par projet (participants = équipe, assignés, PM, client).",
  ],
  [
    /projets\/KPIs  kanban     canaux\/DM[\s\S]*?examens       paie       sprints       roadmap    temps réel  présences     recrut\.    bugs\/rapports fichiers/,
    "projets/KPIs  kanban      canaux/DM\n  examens       paie       tâches        roadmap    temps réel  présences     recrut.    bugs/rapports fichiers",
  ],
  [/Pilotage équipe, sprints, rapports/, "Pilotage équipe, tâches, rapports"],
  [
    /Tâches, sprints assignés, messagerie équipe\/projet/,
    "Tâches assignées, messagerie General et chat d'équipe par projet",
  ],
  [/Sprints \/ tâches/g, "Tâches (Kanban)"],
  [/Projets, équipes, sprints, tâches, bugs/g, "Projets, équipes, tâches, bugs"],
  [
    /StartupSprint \/ StartupTask \/ StartupBug :/,
    "StartupTask / StartupBug (modèle StartupSprint conservé côté API pour métriques historiques) :",
  ],
  [
    /metricName, metricValue, metricType \(mrr, sprint_velocity, task_progress, custom…\), projectId/,
    "metricName, metricValue, metricType (mrr, task_progress, bugs_open, custom…), projectId",
  ],
  [
    /StartupTeam ──&lt; StartupProject &gt;── StartupTask[\s\S]*?└── Conversation \(chat projet\)/,
    `StartupTeam ──< StartupProject >── StartupTask
                     │                    │
                     ├── StartupBug       ├── commentaires
                     ├── StartupKPI       ├── Roadmap (phases/items, sync tâches)
                     └── Conversation (chat équipe projet)`,
  ],
  [/Compteurs projets, sprints actifs, bugs critiques, KPIs/, "Compteurs projets, tâches ouvertes, bugs critiques, KPIs"],
  [/Projets assignés, tâches ouvertes, sprints/, "Projets assignés, tâches ouvertes, roadmap"],
  [
    /sprint_progress[\s\S]*?Avancement du sprint actif/,
    "task_progress\n\nProgression des tâches du projet",
  ],
  [
    /Tâche\/Sprint\/Bug\/Roadmap modifié/,
    "Tâche/Bug/Roadmap modifié (sync bidirectionnelle tâche ↔ item roadmap)",
  ],
  [
    /generateProjectReport\(\) — agrège projet, équipe, tâches, sprints, KPIs, bugs, activité/,
    "generateProjectReport() — agrège projet, équipe, tâches, KPIs, bugs, activité",
  ],
  [/sprint_velocity[\s\S]*?Capacité de l'équipe ; planification des sprints futurs/, "task_velocity\n\nCapacité de l'équipe ; tendance de livraison des tâches"],
  [
    /GET\|POST \/sprints, \/tasks, \/bugs, \/kpis/,
    "GET|POST /tasks, /bugs, /kpis, /roadmap",
  ],
  [/Sprint board Kanban/, "Board Kanban des tâches (vue Tasks)"],
  [
    /StartupTask \/ StartupBug \(modèle StartupSprint conservé côté API pour métriques historiques\) :/,
    "StartupTask / StartupBug :",
  ],
  [
    /sprint_progress\n\nSuivi de l'itération agile en cours ; ajustement de la vélocité/,
    "bugs_open\n\nNombre de bugs ouverts ; priorisation qualité",
  ],
  [
    /Assignation projet → équipe[\s\S]*?Figure 6 — Flux messagerie team-scoped/,
    `Canal General (tous les membres du workspace)
         │
         ▼ Sélection d'un projet dans Messages
         │
         ▼ POST /startup/projects/:id/conversation → ensureProjectConversation()
         │
         ├── Crée/met à jour Conversation (linkedStartupProjectId)
         ├── Participants = équipe + assignés + leaders + client lié
         │
         ▼ Filtrage : membres ne voient que les projets auxquels ils participent

Figure 6 — Flux messagerie General + chat équipe par projet`,
  ],
  [
    /6\. Startup[\s\S]*?startupService\.js, startupTaskRoadmapSync\.js, Startup\*\.tsx/,
    `6. Startup

Projets, équipes, tâches, bugs, sync roadmap

startupService.js, startupTaskRoadmapSync.js, Startup*.tsx

Synchronisation tâches ↔ roadmap (startupTaskRoadmapSync.js) : chaque tâche projet est reflétée dans la phase « Tasks » de la roadmap ; les changements de statut sont propagés dans les deux sens et déclenchent syncProjectKpis.`,
  ],
];

for (const [pattern, value] of replacements) {
  text = text.replace(pattern, value);
}

text = text.replace(/\bsprint_progress\b/g, "bugs_open");
text = text.replace(/\bsprint_velocity\b/g, "task_velocity");
text = text.replace(/StartupSprint\s*\/\s*/g, "");
text = text.replace(/, sprints,/g, ", tâches,");
text = text.replace(/ sprints,/g, " tâches,");
text = text.replace(/ sprints /g, " tâches ");
text = text.replace(/\(tâches, sprints,/g, "(tâches,");

// Drop lines that still promote sprint UI
const dropPatterns = [
  /^.*Sprint dashboard.*$/i,
  /^.*Sprint board.*$/i,
  /^.*vue sprints.*$/i,
];

const paras = text.split(/\n\n+/).filter((p) => {
  const t = p.trim();
  if (!t) return false;
  return !dropPatterns.some((re) => re.test(t));
});

text = paras.join("\n\n");

// Markdown structure
const lines = text.split("\n");
const md = [];
for (const line of lines) {
  const t = line.trim();
  if (/^Chapitre \d+ —/.test(t)) {
    md.push(`\n## ${t}\n`);
    continue;
  }
  if (/^(\d+\.\d+(?:\.\d+)?)\s+/.test(t)) {
    const m = t.match(/^(\d+\.\d+(?:\.\d+)?)\s+(.*)/);
    if (m) {
      const depth = (m[1].match(/\./g) || []).length;
      md.push(`${"#".repeat(Math.min(depth + 2, 4))} ${m[1]} ${m[2]}`);
      continue;
    }
  }
  if (t === "Table des matières" || t === "Table des figures" || t === "Remerciements" || t === "Résumé" || t === "Abstract" || t === "Annexes") {
    md.push(`\n## ${t}\n`);
    continue;
  }
  if (t === "Page de garde") {
    md.push("# Smart Digital Workspace (SDW)\n\n**Rapport de stage — Clever Office Marrakech**\n");
    continue;
  }
  md.push(line);
}

const header = `<!-- Generated by sync_rapport.mjs — do not edit docx directly -->\n\n`;
fs.writeFileSync(out, header + md.join("\n"), "utf8");
console.log("Wrote", out);
