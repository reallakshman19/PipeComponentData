export const SAMPLE_ORTHO_3D = {
  unit: 'mm',
  nodes: [
    { id: 'A1', x: 0, y: 0, z: 4600, restraint: 'ANCHOR' },
    { id: 'E1', x: 6000, y: 0, z: 4600, restraint: 'FREE' },
    { id: 'E2', x: 6000, y: 4000, z: 4600, restraint: 'FREE' },
    { id: 'A2', x: 6000, y: 4000, z: 7600, restraint: 'ANCHOR' },
  ],
  segments: [
    { id: 'SEG-1', startNodeId: 'A1', endNodeId: 'E1', type: 'PIPE', material: 'Carbon Steel', diameter: 219.1, thickness: 8.18, meta: { od_mm: 219.1, wall_mm: 8.18, tOperate: 350, tInstall: 70 } },
    { id: 'SEG-2', startNodeId: 'E1', endNodeId: 'E2', type: 'ELBOW', material: 'Carbon Steel', diameter: 219.1, thickness: 8.18, meta: { od_mm: 219.1, wall_mm: 8.18, tOperate: 350, tInstall: 70 } },
    { id: 'SEG-3', startNodeId: 'E2', endNodeId: 'A2', type: 'PIPE', material: 'Carbon Steel', diameter: 219.1, thickness: 8.18, meta: { od_mm: 219.1, wall_mm: 8.18, tOperate: 350, tInstall: 70 } },
  ],
};

export const SAMPLE_BRANCH_TEE = {
  unit: 'mm',
  nodes: [
    { id: 'H1', x: 0, y: 0, z: 4600, restraint: 'ANCHOR' },
    { id: 'TEE1', x: 10000, y: 0, z: 4600, restraint: 'FREE', type: 'tee' },
    { id: 'H2', x: 20000, y: 0, z: 4600, restraint: 'ANCHOR' },
    { id: 'B1', x: 10000, y: 3600, z: 4600, restraint: 'ANCHOR' },
  ],
  segments: [
    { id: 'HDR-1', startNodeId: 'H1', endNodeId: 'TEE1', type: 'PIPE', material: 'Carbon Steel', diameter: 406.4, thickness: 9.53, meta: { od_mm: 406.4, wall_mm: 9.53, tOperate: 300, tInstall: 70 } },
    { id: 'HDR-2', startNodeId: 'TEE1', endNodeId: 'H2', type: 'PIPE', material: 'Carbon Steel', diameter: 406.4, thickness: 9.53, meta: { od_mm: 406.4, wall_mm: 9.53, tOperate: 300, tInstall: 70 } },
    { id: 'BR-1', startNodeId: 'TEE1', endNodeId: 'B1', type: 'TEE', material: 'Carbon Steel', diameter: 168.3, thickness: 7.11, meta: { od_mm: 168.3, wall_mm: 7.11, tOperate: 300, tInstall: 70 } },
  ],
};
