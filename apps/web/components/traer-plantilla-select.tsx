'use client';

import { useState } from 'react';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { browserApiFetch, BrowserApiError } from '../lib/browser-api-client';
import { PlantillaParaImportar, TemplateDetailApi } from '../lib/routine-types';
import { aPlantillaParaImportar } from '../lib/routine-days';

interface ExerciseSummary {
  id: string;
  nombre: string;
  nombreCatalogo?: string | null;
  imageUrl: string | null;
}

async function cargarPlantilla(id: string): Promise<PlantillaParaImportar> {
  const detalle = await browserApiFetch<TemplateDetailApi>(`routine-templates/${id}`);
  const ids = [...new Set(detalle.dias.flatMap((d) => d.ejercicios.map((e) => e.exerciseId)))];
  const resumenes =
    ids.length > 0
      ? await browserApiFetch<ExerciseSummary[]>(`exercises/by-ids?ids=${ids.join(',')}`)
      : [];
  return aPlantillaParaImportar(detalle, new Map(resumenes.map((r) => [r.id, r])));
}

/**
 * Desplegable directo: al elegir una plantilla se trae completa (reemplaza los
 * días actuales). `confirmarReemplazo` permite avisar antes de pisar trabajo.
 */
export function TraerPlantillaSelect({
  plantillas,
  confirmarReemplazo,
  onImportar,
}: {
  plantillas: Array<{ id: string; nombre: string }>;
  confirmarReemplazo: () => Promise<boolean>;
  onImportar: (plantilla: PlantillaParaImportar) => void;
}) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function elegir(id: string) {
    if (!id) return;
    setError(null);
    if (!(await confirmarReemplazo())) return;
    setCargando(true);
    try {
      const plantilla = await cargarPlantilla(id);
      if (plantilla.dias.length === 0) {
        setError('Esa plantilla todavía no tiene ejercicios.');
        return;
      }
      onImportar(plantilla);
    } catch (err) {
      setError(err instanceof BrowserApiError ? err.message : 'No se pudo cargar la plantilla.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <NativeSelect
          aria-label="Traer de plantilla"
          value=""
          disabled={cargando || plantillas.length === 0}
          onChange={(e) => void elegir(e.target.value)}
        >
          <NativeSelectOption value="">Traer de plantilla...</NativeSelectOption>
          {plantillas.map((p) => (
            <NativeSelectOption key={p.id} value={p.id}>
              {p.nombre}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {cargando && <Spinner />}
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
