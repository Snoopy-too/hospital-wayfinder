import './styles.css';
import { NavigationEngine } from './application/navigationEngine';
import { TeacherRouteService } from './application/teacherService';
import { HospitalGraph } from './domain/graph';
import { loadValidatedHospitalLayout } from './domain/hospitalLayout';
import { UrlQuerySchema } from './domain/schemas';
import { AnimeHospitalAudio } from './infrastructure/audio/soundEffects';
import { IpadTouchController } from './infrastructure/input/ipadTouchController';
import { HospitalViewport } from './infrastructure/three/hospitalViewport';
import { HudController } from './infrastructure/ui/hudController';

function parseQueryConfig() {
  const params = new URLSearchParams(window.location.search);
  const teacherParam = params.get('teacher') ?? params.get('nurse') ?? params.get('map');
  const langParam = params.get('lang');
  const startParam = params.get('start') ?? undefined;

  const parsed = UrlQuerySchema.safeParse({
    teacher: teacherParam === '1' || teacherParam === 'true',
    lang: langParam === 'en' ? 'en' : 'bi',
    start: startParam,
  });

  if (parsed.success) {
    return parsed.data;
  }
  return { teacher: false, lang: 'bi' as const, start: undefined };
}

function bootstrap(): void {
  const viewportRoot = document.getElementById('viewport-root');
  const hudRoot = document.getElementById('hud-root');
  if (!viewportRoot || !hudRoot) {
    throw new Error('Missing #viewport-root or #hud-root mount elements');
  }

  const config = parseQueryConfig();
  const layout = loadValidatedHospitalLayout();
  const graph = new HospitalGraph(layout);
  const audio = new AnimeHospitalAudio();
  const engine = new NavigationEngine(layout, graph, audio);
  const routeService = new TeacherRouteService(layout, graph);

  if (config.start) {
    engine.resetToPreset(config.start);
  }

  const viewport = new HospitalViewport(viewportRoot, layout, graph, engine, config.lang);
  const touchController = new IpadTouchController(viewport.getCanvas(), engine, viewport);

  new HudController(
    hudRoot,
    layout,
    engine,
    audio,
    routeService,
    config.lang,
    config.teacher,
    {
      onLanguageChange: (lang) => viewport.setLanguage(lang),
    }
  );

  // Clean disposal on page unload to protect iPad Safari WebGL memory
  window.addEventListener('beforeunload', () => {
    touchController.dispose();
    viewport.dispose();
  });
}

bootstrap();
