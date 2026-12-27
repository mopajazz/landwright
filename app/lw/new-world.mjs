// A new world is always the same square, level and all land or all water.
export const CANVAS=256;
const LEVEL={land:80,water:30};
export const startGround=kind=>new Float32Array(CANVAS*CANVAS).fill(LEVEL[kind]);
