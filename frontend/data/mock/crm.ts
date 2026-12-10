import type { Client, Lead } from "@/types/dashboard";

export const CLIENTS: Client[] = [
  { id: "c1", name: "Ethan Parker", company: "Acme Studio", email: "ethan@acme.co", phone: "+1 415 555 0101", status: "active", industry: "Design", lifetimeValue: 48000, owner: "Olivia Brown", createdAt: "2025-03-12" },
  { id: "c2", name: "Linda Smith", company: "GreenLeaf", email: "linda@greenleaf.io", phone: "+1 415 555 0102", status: "active", industry: "Retail", lifetimeValue: 31200, owner: "Mia Turner", createdAt: "2025-05-02" },
  { id: "c3", name: "Daniel Carter", company: "Spectrum", email: "daniel@spectrum.com", phone: "+1 415 555 0103", status: "active", industry: "E-commerce", lifetimeValue: 72500, owner: "Olivia Brown", createdAt: "2024-11-19" },
  { id: "c4", name: "Natalie Collins", company: "NovaBrand", email: "natalie@novabrand.co", phone: "+1 415 555 0104", status: "inactive", industry: "Marketing", lifetimeValue: 12800, owner: "Noah Wilson", createdAt: "2025-01-08" },
  { id: "c5", name: "Michael Turner", company: "NextWave", email: "michael@nextwave.dev", phone: "+1 415 555 0105", status: "active", industry: "SaaS", lifetimeValue: 96400, owner: "Mia Turner", createdAt: "2024-08-27" },
  { id: "c6", name: "Alexander Reed", company: "Momentum", email: "alex@momentum.app", phone: "+1 415 555 0106", status: "churned", industry: "Logistics", lifetimeValue: 8900, owner: "Noah Wilson", createdAt: "2024-12-03" },
  { id: "c7", name: "Sofia Alvarez", company: "Horizon", email: "sofia@horizon.agency", phone: "+1 415 555 0107", status: "active", industry: "Agency", lifetimeValue: 54100, owner: "Olivia Brown", createdAt: "2025-06-21" },
  { id: "c8", name: "Priya Nair", company: "Vertex Systems", email: "priya@vertex.systems", phone: "+1 415 555 0108", status: "active", industry: "Manufacturing", lifetimeValue: 128000, owner: "Mia Turner", createdAt: "2024-06-15" },
  { id: "c9", name: "Tom Becker", company: "Laura", email: "tom@laura.studio", phone: "+1 415 555 0109", status: "active", industry: "Hospitality", lifetimeValue: 22300, owner: "Noah Wilson", createdAt: "2025-09-30" },
  { id: "c10", name: "David Harper", company: "BuildFlow", email: "david@buildflow.co", phone: "+1 415 555 0110", status: "inactive", industry: "Construction", lifetimeValue: 17600, owner: "Olivia Brown", createdAt: "2025-02-11" },
  { id: "c11", name: "Grace Kim", company: "CloudBridge", email: "grace@cloudbridge.io", phone: "+1 415 555 0111", status: "active", industry: "SaaS", lifetimeValue: 63900, owner: "Mia Turner", createdAt: "2025-07-07" },
  { id: "c12", name: "Lucas Moreau", company: "PrintPilot", email: "lucas@printpilot.fr", phone: "+33 1 55 50 01 12", status: "active", industry: "Printing", lifetimeValue: 19400, owner: "Noah Wilson", createdAt: "2025-10-14" },
];

export const LEADS: Lead[] = [
  { id: "l1", title: "Website redesign", company: "Orbit Labs", contact: "Hannah Lee", value: 18000, stage: "new", probability: 10, owner: "Olivia Brown", expectedClose: "2027-01-15" },
  { id: "l2", title: "CRM rollout", company: "Bluefin", contact: "Jack Ross", value: 42000, stage: "new", probability: 15, owner: "Mia Turner", expectedClose: "2027-02-01" },
  { id: "l3", title: "Annual retainer", company: "Sunset Foods", contact: "Emma Davis", value: 60000, stage: "qualified", probability: 35, owner: "Noah Wilson", expectedClose: "2026-12-20" },
  { id: "l4", title: "Brand refresh", company: "Kite & Co", contact: "Leo Martin", value: 24000, stage: "qualified", probability: 40, owner: "Olivia Brown", expectedClose: "2027-01-05" },
  { id: "l5", title: "Mobile app MVP", company: "Pulse Health", contact: "Ava Wright", value: 85000, stage: "proposal", probability: 55, owner: "Mia Turner", expectedClose: "2026-12-30" },
  { id: "l6", title: "Ops automation", company: "Harbor Freight Co", contact: "Ryan Cooper", value: 36000, stage: "proposal", probability: 60, owner: "Noah Wilson", expectedClose: "2026-12-18" },
  { id: "l7", title: "E-commerce migration", company: "Petal Market", contact: "Chloe Evans", value: 52000, stage: "negotiation", probability: 75, owner: "Olivia Brown", expectedClose: "2026-12-10" },
  { id: "l8", title: "Support contract", company: "Atlas Legal", contact: "Owen Clark", value: 15000, stage: "negotiation", probability: 80, owner: "Mia Turner", expectedClose: "2026-12-06" },
  { id: "l9", title: "Data dashboard", company: "Spectrum", contact: "Daniel Carter", value: 28000, stage: "won", probability: 100, owner: "Olivia Brown", expectedClose: "2026-11-20" },
  { id: "l10", title: "SEO package", company: "Nimbus", contact: "Zoe Hall", value: 9000, stage: "lost", probability: 0, owner: "Noah Wilson", expectedClose: "2026-11-12" },
];
