-- CreateEnum
CREATE TYPE "StatusOrdemLiturgica" AS ENUM ('RASCUNHO', 'FINALIZADA');

-- CreateTable
CREATE TABLE "OrdemLiturgica" (
    "id" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "status" "StatusOrdemLiturgica" NOT NULL DEFAULT 'RASCUNHO',
    "aberturaTipo" TEXT,
    "aberturaObs" TEXT,
    "temApresentacoes" BOOLEAN,
    "apresentacoes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "louvores" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tema" TEXT,
    "citacao" TEXT,
    "oracoesObs" TEXT,
    "nomesFinalizados" JSONB,
    "finalizadaEm" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrdemLiturgica_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrdemLiturgica_data_key" ON "OrdemLiturgica"("data");
