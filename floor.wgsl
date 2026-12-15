const FLOOR_HALF_SIZE = 50.0;

@group(0) @binding(0) var<uniform> viewProj: mat4x4f;

struct VSOutput {
    @builtin(position) position: vec4f,
    @location(0) worldPos: vec3f,
}

@vertex fn vs(@builtin(vertex_index) vertexIndex: u32) -> VSOutput {
    let corners = array(
        vec2f(-1, -1), vec2f( 1, -1), vec2f( 1, 1),
        vec2f(-1, -1), vec2f( 1,  1), vec2f(-1, 1),
    );
    let c = corners[vertexIndex];

    var out: VSOutput;
    out.worldPos = vec3f(c.x, 0.0, c.y) * FLOOR_HALF_SIZE;
    out.position = viewProj * vec4f(out.worldPos, 1.0);
    return out;
}

@fragment fn fs(in: VSOutput) -> @location(0) vec4f {
    let cell = floor(in.worldPos.xz);
    let checker = abs(cell.x + cell.y) % 2.0;
    return vec4f(vec3f(checker), 1.0);
}