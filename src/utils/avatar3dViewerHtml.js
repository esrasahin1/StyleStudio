// Pure offline HTML document builder for StyleStudio's 3D GLB Avatar WebView.
// Embeds the locally bundled Three.js + GLTFLoader + OrbitControls runtime
// with zero external URLs, CDNs, fonts, or network requests.

const DEFAULT_BACKGROUND_HEX = '#F5F0E8';

function escapeInlineScript(source) {
  if (typeof source !== 'string') {
    return '';
  }
  return source.replace(/<\/script/gi, '<\\/script');
}

/**
 * Builds a self-contained offline HTML document that initializes a Three.js
 * WebGL scene with studio lighting, OrbitControls touch rotation, automatic
 * camera framing, and a chunked base64 GLB loader bridge.
 */
export function buildAvatar3dHtmlDocument(
  threeBundleJs,
  { backgroundColor = DEFAULT_BACKGROUND_HEX } = {}
) {
  const safeBundle = escapeInlineScript(threeBundleJs);
  const safeBg =
    typeof backgroundColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(backgroundColor)
      ? backgroundColor
      : DEFAULT_BACKGROUND_HEX;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: radial-gradient(circle at 50% 38%, #FAF6F0 0%, ${safeBg} 58%, #E9DFD1 100%);
    touch-action: none;
  }
  #stage {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
  }
</style>
</head>
<body>
<canvas id="stage"></canvas>
<script>${safeBundle}</script>
<script>
(function () {
  function post(payload) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (_e) {}
  }

  function fail(reason, err) {
    var msg = err && err.message ? String(err.message) : String(err || reason || 'Unknown 3D viewer error');
    post({ type: 'ERROR', reason: reason || 'viewer_error', message: msg });
  }

  window.addEventListener('error', function (ev) {
    fail('runtime_error', ev && ev.message ? ev.message : 'Script error');
  });

  if (!window.StyleStudioThree || !window.StyleStudioThree.THREE || !window.StyleStudioThree.GLTFLoader || !window.StyleStudioThree.OrbitControls) {
    fail('three_missing', 'Offline Three.js runtime failed to initialize.');
    return;
  }

  var THREE = window.StyleStudioThree.THREE;
  var GLTFLoader = window.StyleStudioThree.GLTFLoader;
  var OrbitControls = window.StyleStudioThree.OrbitControls;

  var canvas = document.getElementById('stage');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (e) {
    fail('webgl_unavailable', e);
    return;
  }

  if (!renderer || !renderer.getContext()) {
    fail('webgl_context_null', 'WebGL context could not be created.');
    return;
  }

  canvas.addEventListener('webglcontextlost', function (ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    fail('webgl_context_lost', 'WebGL context was lost.');
  }, false);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  var scene = new THREE.Scene();

  var camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
  camera.position.set(0, 1.05, 3.2);

  // Soft luxury studio 3-point lighting
  var hemiLight = new THREE.HemisphereLight(0xfffaf2, 0xd9cbb8, 1.35);
  hemiLight.position.set(0, 3, 0);
  scene.add(hemiLight);

  var keyLight = new THREE.DirectionalLight(0xfff7ec, 1.55);
  keyLight.position.set(1.8, 2.6, 2.8);
  scene.add(keyLight);

  var fillLight = new THREE.DirectionalLight(0xf3ece4, 0.85);
  fillLight.position.set(-2.0, 1.7, 1.6);
  scene.add(fillLight);

  var rimLight = new THREE.DirectionalLight(0xffffff, 0.65);
  rimLight.position.set(0.0, 2.2, -2.5);
  scene.add(rimLight);

  var controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.rotateSpeed = 0.8;
  controls.zoomSpeed = 0.7;
  controls.minPolarAngle = Math.PI * 0.2;
  controls.maxPolarAngle = Math.PI * 0.72;
  controls.target.set(0, 0.86, 0);

  controls.addEventListener('start', function () {
    post({ type: 'GESTURE_START' });
  });
  controls.addEventListener('end', function () {
    post({ type: 'GESTURE_END' });
  });

  var currentModel = null;
  var defaultCamPos = new THREE.Vector3(0, 1.05, 3.2);
  var defaultTarget = new THREE.Vector3(0, 0.86, 0);

  function resize() {
    var w = Math.max(1, window.innerWidth || canvas.clientWidth || 300);
    var h = Math.max(1, window.innerHeight || canvas.clientHeight || 400);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  window.addEventListener('resize', resize);
  resize();

  function frameModel(root) {
    root.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) {
      return null;
    }

    var size = new THREE.Vector3();
    var center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Center X/Z at origin and rest feet on Y = 0
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);

    var fittedBox = new THREE.Box3().setFromObject(root);
    var fittedSize = new THREE.Vector3();
    fittedBox.getSize(fittedSize);

    var height = Math.max(fittedSize.y, 0.1);
    var width = Math.max(fittedSize.x, 0.1);
    var vFov = (camera.fov * Math.PI) / 180;
    var hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);

    var distV = (height * 0.56) / Math.tan(vFov / 2);
    var distH = (width * 0.68) / Math.tan(hFov / 2);
    var dist = Math.max(distV, distH) * 1.1;

    var targetY = height * 0.51;
    defaultTarget.set(0, targetY, 0);
    defaultCamPos.set(0, targetY + height * 0.03, dist);

    camera.position.copy(defaultCamPos);
    controls.target.copy(defaultTarget);
    controls.minDistance = Math.max(0.6, dist * 0.58);
    controls.maxDistance = dist * 1.55;
    controls.update();

    return {
      width: Number(fittedSize.x.toFixed(3)),
      height: Number(fittedSize.y.toFixed(3)),
      depth: Number(fittedSize.z.toFixed(3)),
    };
  }

  function decodeBase64ToArrayBuffer(b64) {
    var binary = window.atob(b64);
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  var glbChunks = [];

  window.__ssResetGlbChunks = function () {
    glbChunks = [];
  };

  window.__ssAppendGlbChunk = function (chunk) {
    if (typeof chunk === 'string' && chunk.length > 0) {
      glbChunks.push(chunk);
    }
  };

  window.__ssResetCamera = function () {
    camera.position.copy(defaultCamPos);
    controls.target.copy(defaultTarget);
    controls.update();
  };

  window.__ssLoadGlbFromChunks = function () {
    try {
      var joined = glbChunks.join('');
      glbChunks = [];
      if (!joined) {
        fail('empty_glb', 'No GLB data received.');
        return;
      }

      var arrayBuffer = decodeBase64ToArrayBuffer(joined);
      joined = '';

      var loader = new GLTFLoader();
      loader.parse(
        arrayBuffer,
        '',
        function (gltf) {
          try {
            if (currentModel) {
              scene.remove(currentModel);
              currentModel = null;
            }

            var root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
            if (!root) {
              fail('empty_scene', 'GLB contained no scene.');
              return;
            }

            var meshCount = 0;
            root.traverse(function (node) {
              if (node && node.isMesh) {
                meshCount += 1;
                var nodeName = String(node.name || '').toLowerCase();
                var mats = Array.isArray(node.material) ? node.material : [node.material];
                for (var i = 0; i < mats.length; i++) {
                  var mat = mats[i];
                  if (!mat) continue;
                  var mName = String(mat.name || '').toLowerCase();

                  if (mName === 'human.body' || nodeName === 'human_export' || nodeName === 'human') {
                    // MakeHuman/MPFB2 exports skin with alphaMode BLEND even though the
                    // diffuse PNG is opaque RGB. Forcing opaque + depthWrite + FrontSide
                    // ensures eyelids properly occlude eyeballs, outer lips occlude the
                    // red inner mouth cavity, and scalp never sorts over hair cards.
                    mat.transparent = false;
                    mat.depthWrite = true;
                    mat.depthTest = true;
                    mat.alphaTest = 0;
                    mat.side = THREE.FrontSide;
                    node.renderOrder = 0;
                  } else if (mName.indexOf('hair') !== -1) {
                    // Alpha-cutout hair cards write depth cleanly so overlapping hair
                    // layers never sort behind the scalp or show bald gaps on rotation.
                    mat.transparent = false;
                    mat.alphaTest = 0.3;
                    mat.depthWrite = true;
                    mat.depthTest = true;
                    mat.side = THREE.DoubleSide;
                    node.renderOrder = 1;
                  } else if (mName === 'makeskinmaterial' || nodeName.indexOf('high-poly') !== -1) {
                    // Eyeballs sit inside the now-opaque eye sockets; FrontSide prevents
                    // rear eyeball faces from bleeding through while keeping cornea blend.
                    mat.transparent = true;
                    mat.depthWrite = false;
                    mat.depthTest = true;
                    mat.side = THREE.FrontSide;
                    node.renderOrder = 1;
                  } else if (mName.indexOf('eyelash') !== -1 || mName.indexOf('eyebrow') !== -1) {
                    // Soft alpha-blended lashes and brows render cleanly over opaque skin.
                    mat.transparent = true;
                    mat.alphaTest = 0.05;
                    mat.depthWrite = false;
                    mat.depthTest = true;
                    mat.side = THREE.DoubleSide;
                    node.renderOrder = 2;
                  }
                  mat.needsUpdate = true;
                }
              }
            });

            scene.add(root);
            currentModel = root;
            var bounds = frameModel(root);
            renderer.render(scene, camera);

            post({
              type: 'MODEL_LOADED',
              meshCount: meshCount,
              bounds: bounds,
            });
          } catch (innerErr) {
            fail('scene_setup_error', innerErr);
          }
        },
        function (parseErr) {
          fail('glb_parse_error', parseErr);
        }
      );
    } catch (e) {
      glbChunks = [];
      fail('glb_decode_error', e);
    }
  };

  var rafId = 0;
  function animate() {
    rafId = window.requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  post({ type: 'VIEWER_READY' });
})();
</script>
</body>
</html>`;
}
