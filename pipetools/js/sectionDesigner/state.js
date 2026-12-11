import {rackUndoRecord,undoRackFields} from '../common/designProposals.js';
import {rackCandidate} from '../bundle/rackDesignStudy.js';
import {rackOwnerMethod} from '../../../src/engine/project/analysisMethod.js';
import { outboardLine } from '../../../src/engine/rack/rackColumnWidth.js';
import {
  DEFAULT_GLOBAL_SETTINGS,
  DEFAULT_STRUCTURAL_SETTINGS,
  LINE_COLORS,
  PIPE_RACK_STATE_SCHEMA_VERSION,
  RACK_PRESETS,
  createDefaultLine,
} from './defaults.js';
import { planSmartTierFix } from '../../../src/engine/rack/smartTier.js';
import { numeric, readFiniteNumber } from './units.js';

export function createInitialSectionDesignerState(presetKey = 'default',staticAnalysisMethod) {
  const preset = RACK_PRESETS[presetKey] ?? RACK_PRESETS.default;
  return {
    schemaVersion: PIPE_RACK_STATE_SCHEMA_VERSION,
    presetKey,
    globalSettings: {...structuredClone(preset.globalSettings ?? DEFAULT_GLOBAL_SETTINGS),...(staticAnalysisMethod?{staticAnalysisMethod}:{})},
    structuralSettings: structuredClone(preset.structuralSettings ?? DEFAULT_STRUCTURAL_SETTINGS),
    lines: structuredClone(preset.lines),
    selectedLineId: preset.lines[0]?.id ?? null,
    editingLineId: null,
    loopResults: null,
    logStream: ['[000] [SOLVER] Section Designer initialized.'],
    logSequence: 1,
    ui: {
      measureMode: false,
      terminalOpen: true,
      summaryOpen: true,
      planViewOpen: true,
      planViewWidth: 360,
      bottomTab: 'weights',
      centerTab: 'section',
      linkSectionToLoop: true,
      loopPlanTierFilter: 'all',
      openSections: { pipeMetadata: true, tierConfig: false, misc: false, smartWeights: false, spacingRuleset: false },
    },
  };
}

function appendLog(state, message) {
  const seq = state.logSequence || 0;
  const tag = `[${String(seq).padStart(3, '0')}] ${message}`;
  return { logSequence: seq + 1, logStream: [...(state.logStream || []).slice(-99), tag] };
}

export function reduceSectionDesignerState(state, action = {}) {
  const s = state ?? createInitialSectionDesignerState();
  switch (action.type) {
    case 'LOAD_PRESET': {
      const next = createInitialSectionDesignerState(action.presetKey || 'default',action.staticAnalysisMethod??rackOwnerMethod(s.globalSettings));
      return { ...next, ui: { ...s.ui }, ...appendLog(next, `[PRESET] Loaded ${RACK_PRESETS[action.presetKey]?.label ?? 'preset'}.`) };
    }
    case 'ADD_LINE': {
      const maxNum = s.lines.reduce((max, item) => {
        const m = /^L(\d+)$/.exec(item?.id || '');
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);
      const id = `L${maxNum + 1}`;
      const newLine = createDefaultLine({
        id, color: LINE_COLORS[s.lines.length % LINE_COLORS.length],
        tInstall: s.globalSettings.tInstall ?? 70,
      }, s.lines.length);
      return {
        ...s,
        lines: [...s.lines, newLine],
        selectedLineId: id,
        editingLineId: id,
        loopResults: null,
        ...appendLog(s, `[SYS] Added line ${id} (NPS ${newLine.sizeNps}" Sch ${newLine.schedule}).`),
      };
    }
    case 'REMOVE_LINE': {
      const nextLines = s.lines.filter((line) => line.id !== action.id);
      return {
        ...s,
        lines: nextLines,
        selectedLineId: s.selectedLineId === action.id ? (nextLines[0]?.id ?? null) : s.selectedLineId,
        editingLineId: s.editingLineId === action.id ? null : s.editingLineId,
        loopResults: null,
        ...appendLog(s, `[SYS] Removed line ${action.id}.`),
      };
    }
    case 'UPDATE_LINE': {
      return {
        ...s,
        lines: s.lines.map((line) => (line.id === action.id ? { ...line, [action.key]: action.value } : line)),
        loopResults: null,
      };
    }
    case 'SELECT_LINE':
      return { ...s, selectedLineId: action.id, editingLineId: action.toggleEdit ? (s.editingLineId === action.id ? null : action.id) : s.editingLineId };
    case 'MOVE_PIPE_TIER': {
      const numTiers = Math.max(1, parseInt(s.structuralSettings.numTiers || 3, 10));
      return {
        ...s,
        lines: s.lines.map((line) => {
          if (line.id !== action.id) return line;
          const nextTier = Math.max(1, Math.min(numTiers, parseInt(line.tier || 1, 10) + parseInt(action.direction || 0, 10)));
          return nextTier === Number(line.tier) ? line : { ...line, tier: nextTier, tierLocked: true, userOrderIndex: null };
        }),
        loopResults: null,
      };
    }
    case 'SET_PIPE_MANUAL_POSITION': {
      const snapped = Math.round(numeric(action.x_mm, 0) / 50) * 50;
      const next = {
        ...s,
        lines: s.lines.map((line) => (line.id === action.id ? { ...line, spacing_override: snapped } : line)),
      };
      return action.log ? { ...next, ...appendLog(next, action.log) } : next;
    }
    case 'CLEAR_MANUAL_POSITIONS':
      return {
        ...s,
        lines: s.lines.map((line) => outboardLine(line) ? line : { ...line, spacing_override: null }),
        ...appendLog(s, '[SYS] Restored automatic positions for main rack pipes.'),
      };
    case 'APPLY_SMART_TIER_FIX': {
      const applied = planSmartTierFix(s.lines, s.structuralSettings, s.globalSettings);
      if (!applied.changed) return s;
      let next = {
        ...s,
        lines: applied.lines,
        structuralSettings: { ...s.structuralSettings, numTiers: applied.numTiers, tierElevations_mm: applied.tierElevations_mm },
        loopResults: null,
      };
      next = { ...next, ...appendLog(next, '[SYSTEM] Applied service tiers and layout scores.') };
      for (const lineLog of applied.logs) next = { ...next, ...appendLog(next, lineLog) };
      return next;
    }
    case 'UPDATE_GLOBAL': {
      const g={...s.globalSettings,[action.key]:action.value},method=action.key==='staticAnalysisMethod'?action.value:action.key==='frameSettings'?action.value?.staticAnalysisMethod:undefined;
      if(method!=null){g.staticAnalysisMethod=method;g.frameSettings={...g.frameSettings,staticAnalysisMethod:method};}
      return {...s,globalSettings:g,loopResults:null};
    }
    case 'UPDATE_STRUCTURAL':
      return { ...s, structuralSettings: { ...s.structuralSettings, [action.key]: action.value }, loopResults: null };
    case 'UPDATE_TIER_ELEVATION': {
      const elev = readFiniteNumber(action.elev_mm);
      if (elev === null) return s;
      return {
        ...s,
        structuralSettings: {
          ...s.structuralSettings,
          tierElevations_mm: { ...(s.structuralSettings.tierElevations_mm || {}), [action.tier]: elev },
        },
      };
    }
    case 'APPLY_RACK_DESIGN': {
      try{const next=rackCandidate(s,action.patch),undo=rackUndoRecord(s,next,action.patch),message='Applied '+undo.fields.length+' rack fields; recalculate current owner. Stiffness remains an explicit assumption.';return {...next,designRackUndo:undo.fields.length?undo:s.designRackUndo,designRackMessage:message,designLastProposal:action.proposalId??null,loopResults:null,...appendLog(s,'[DESIGN] '+message)};}catch(e){return {...s,designLastProposal:null,designRackMessage:e.message,...appendLog(s,'[DESIGN] '+e.message)};}
    }
    case 'UNDO_RACK_DESIGN': {
      const u=s.designRackUndo;if(!u)return s;const out=undoRackFields(s,u),message='Restored '+out.restored+' rack fields; '+out.remaining.length+' conflicts retained.';
      return {...out.project,designRackUndo:out.remaining.length?{...u,fields:out.remaining}:null,designRackMessage:message,loopResults:null,...appendLog(s,'[DESIGN] '+message)};
    }
    case 'UPDATE_LOOP_OVERRIDE': {
      const dim = action.dim === 'H_ft' ? 'H_ft' : 'W_ft';
      const val = readFiniteNumber(action.value);
      const nextLines = s.lines.map((line) => {
        if (line.id !== action.id) return line;
        const nextOv = { ...line.loopOverrides };
        if (val === null) delete nextOv[dim];
        else nextOv[dim] = val;
        if (!Object.keys(nextOv).length) {
          const { loopOverrides: _drop, ...rest } = line;
          return rest;
        }
        return { ...line, loopOverrides: nextOv };
      });
      const logMsg = val === null
        ? `[OVERRIDE] Cleared ${action.id} ${dim} override.`
        : `[OVERRIDE] Set ${action.id} ${dim} = ${val.toFixed(2)} ft${(dim==='H_ft'?val<0:val<=0) ? ' (INVALID DIMENSION)' : ''}.`;
      return { ...s, lines: nextLines, loopResults: null, ...appendLog(s, logMsg) };
    }
    case 'CLEAR_LOOP_OVERRIDES': {
      const nextLines = s.lines.map((line) => {
        if (action.id && line.id !== action.id) return line;
        const { loopOverrides: _drop, ...rest } = line;
        return rest;
      });
      const msg = action.id ? `[OVERRIDE] Reset ${action.id} loop overrides.` : '[OVERRIDE] Reset all loop W/H overrides.';
      return { ...s, lines: nextLines, loopResults: null, ...appendLog(s, msg) };
    }
    case 'UPDATE_LINE_EQUIPMENT': {
      const keys = String(action.path || '').split('.').filter(Boolean);
      const nextLines = s.lines.map((line) => {
        if (line.id !== action.id || !keys.length) return line;
        const eq = structuredClone(line.equipment || {});
        if (keys.length === 1) eq[keys[0]] = action.value;
        else { eq[keys[0]] = { ...(eq[keys[0]] || {}), [keys[1]]: action.value }; }
        return { ...line, equipment: eq };
      });
      return { ...s, lines: nextLines, ...appendLog(s, `[EQUIP] Updated ${action.id}.${action.path}`) };
    }
    case 'ADD_BAY': {
      const bays = Array.isArray(s.globalSettings?.bays) && s.globalSettings.bays.length
        ? s.globalSettings.bays
        : [{ id: 'B1', spanFt: s.globalSettings?.anchorDistanceFt ?? 200, centerFraction: 0.5 }];
      const nextBays = [...bays, { id: `B${bays.length + 1}`, spanFt: s.globalSettings?.anchorDistanceFt ?? 200, centerFraction: 0.5 }];
      return { ...s, globalSettings: { ...s.globalSettings, bays: nextBays }, ...appendLog(s, `[SYS] Added rack bay B${bays.length + 1}.`) };
    }
    case 'UPDATE_BAY': {
      const bays = Array.isArray(s.globalSettings?.bays) && s.globalSettings.bays.length
        ? s.globalSettings.bays
        : [{ id: 'B1', spanFt: s.globalSettings?.anchorDistanceFt ?? 200, centerFraction: 0.5 }];
      const spanFt = readFiniteNumber(action.spanFt);
      if (!(spanFt > 0)) return s;
      const nextBays = bays.map((b, i) => (i === action.index ? { ...b, spanFt } : b));
      return { ...s, globalSettings: { ...s.globalSettings, bays: nextBays } };
    }
    case 'REMOVE_BAY': {
      const bays = s.globalSettings?.bays || [];
      if (bays.length <= 1) return s;
      const nextBays = bays.filter((_, i) => i !== action.index).map((b, i) => ({ ...b, id: `B${i + 1}` }));
      return { ...s, globalSettings: { ...s.globalSettings, bays: nextBays }, ...appendLog(s, '[SYS] Removed rack bay.') };
    }
    case 'SET_LOOP_RESULTS': {
      const msg = `[LOOP] Nested loop calculation completed (${action.results?.status ?? 'DONE'}).`;
      return { ...s, loopResults: action.results ?? null, ...appendLog(s, msg) };
    }
    case 'IMPORT_SNAPSHOT': {
      const snap = action.snapshot;
      if (!snap || !Array.isArray(snap.lines)) return { ...s, ...appendLog(s, '[IMPORT] Invalid snapshot ignored.') };
      const defaults = createInitialSectionDesignerState('default',rackOwnerMethod(s.globalSettings));
      const full = snap.inputSchema === 'rack-project-input/v1' && snap.structuralSettings && snap.globalSettings;
      return {
        ...s,
        globalSettings: { ...(full ? {} : defaults.globalSettings), ...snap.globalSettings },
        structuralSettings: { ...(full ? {} : defaults.structuralSettings), ...snap.structuralSettings },
        lines: snap.lines.map((l, idx) => ({...createDefaultLine(l, idx),...(l.physicalRoute?{physicalRoute:structuredClone(l.physicalRoute)}:{})})),
        selectedLineId: snap.lines[0]?.id ?? null,
        loopResults: snap.results ?? null,
        ...appendLog(s, '[IMPORT] Loaded piperack-state-v1 JSON snapshot.'),
      };
    }
    case 'PUSH_LOG':
      return { ...s, ...appendLog(s, action.message) };
    case 'CLEAR_LOGS':
      return { ...s, logStream: [], logSequence: 0 };
    case 'UPDATE_UI':
      return { ...s, ui: { ...s.ui, ...(action.patch || {}) } };
    case 'TOGGLE_SECTION':
      return {
        ...s,
        ui: {
          ...s.ui,
          openSections: { ...(s.ui.openSections || {}), [action.section]: !s.ui.openSections?.[action.section] },
        },
      };
    default:
      return s;
  }
}
