-- Ajoute la valeur d'enum `gestionnaire_budget` présente dans prisma/schema.prisma
-- mais absente de la migration initiale.
ALTER TYPE "ProgramRole" ADD VALUE IF NOT EXISTS 'gestionnaire_budget';
