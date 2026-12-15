@group(0) @binding(0) var<uniform> time: f32;

@vertex fn vs(
    @builtin(vertex_index) vertexIndex : u32
) -> @builtin(position) vec4f {
    let pos = array(
        vec2f( 0.0,  0.5),  // top center
        vec2f(-0.5, -0.5),  // bottom left
        vec2f( 0.5, -0.5)   // bottom right
    );

    return vec4f(pos[vertexIndex], 0.0, 1.0);
}

@fragment fn fs() -> @location(0) vec4f {
    return vec4f(remap(sin(time),  -1, 1),
                 remap(cos(time),  -1, 1), 
                 remap(-sin(time), -1, 1), 
                 remap(-cos(time), -1, 1));
}

fn remap(value: f32, low: f32, high: f32) -> f32 {
    return (value - low) / (high - low);
}