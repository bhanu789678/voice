// Shared terrain definition for Isdalen (heightmap generation + rendering).
const vec2 TMIN = vec2(-3000.0, -1700.0);
const float TSIZE = 6000.0;
const float LAKE_LEVEL = 14.0;

float valleyCenter(float z) { return 150.0 * sin(z * 0.00105 + 0.4) + 60.0 * sin(z * 0.0026 + 2.1); }
float lakeZone(float z) { return smoothstep(760.0, 380.0, z) * smoothstep(-1900.0, -1250.0, z); }
