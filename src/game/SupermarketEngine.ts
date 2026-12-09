import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CheckoutDisplayState,
  DaySummaryData,
  GameHudState,
  HoverTarget,
  PRODUCTS,
  PRODUCT_LIST,
  ProductId,
  SavedStoreState,
  formatRupiah,
} from '../types/game';
import { soundFX } from './audio';
import { CheckoutRig, CustomerMeshParts, ModelFactory, ShelfSlotRef } from './models';
import {
  ReactionTone,
  createCeilingTexture,
  createCeramicTileTexture,
  createCorkboardTexture,
  createPromoPosterTexture,
  createQueueDecalTexture,
  createSignTexture,
  createWallTexture,
  createWelcomeMatTexture,
  createWindowHoursDecalTexture,
  drawOpenClosedSignCanvas,
  drawPosScreenCanvas,
  drawPriceTagCanvas,
  drawReactionBubbleCanvas,
} from './textures';

interface CrateEntity {
  id: string;
  productId: ProductId;
  count: number;
  maxCount: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
}

interface CheckoutBeltItem {
  productId: ProductId;
  name: string;
  price: number;
  scanned: boolean;
  mesh: THREE.Group;
  hitMesh: THREE.Mesh;
  targetPos: THREE.Vector3;
}

type CustomerPhase = 'entering' | 'browsing' | 'picking' | 'queuing' | 'at_register' | 'paying' | 'leaving';

interface CustomerEntity {
  id: string;
  name: string;
  parts: CustomerMeshParts;
  phase: CustomerPhase;
  waypoints: THREE.Vector3[];
  targetShelfSlot: ShelfSlotRef | null;
  desiredCount: number;
  basket: { productId: ProductId; price: number }[];
  waitTimer: number;
  walkCycle: number;
  paymentMethod: 'cash' | 'card';
  cashGiven: number;
  queueIndex: number;
  reactionTimer: number;
}

interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const CUSTOMER_NAMES = [
  'Budi',
  'Siti',
  'Andi',
  'Dewi',
  'Rizky',
  'Putri',
  'Hendra',
  'Maya',
  'Agus',
  'Nadia',
];

const SHIRT_COLORS = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed, 0x0891b2, 0xe11d48];
const HAIR_COLORS = [0x1c1917, 0x451a03, 0x78350f, 0x27272a];

// Reusable math temporaries (zero per-frame GC)
const _centerNDC = new THREE.Vector2(0, 0);
const _tapNDC = new THREE.Vector2(0, 0);
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

let cachedSoftwareGl: boolean | null = null;

function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    return false;
  }
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export class SupermarketEngine {
  private container: HTMLElement;
  private onHudUpdate: (state: GameHudState) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private isTouchMode: boolean;
  private modelFactory!: ModelFactory;
  private anisotropy = 1;

  private frameId = 0;
  private disposed = false;
  private initialized = false;
  private contextLost = false;
  private webglError: string | null = null;
  private lastTime = performance.now();
  private currentMaxDpr = 1.35;
  private perfSampleFrames = 0;
  private perfSampleTime = 0;
  private perfCooldown = 0;
  private raycastCooldown = 0;

  // Player state
  private yaw = 0;
  private pitch = -0.05;
  private playerPos = new THREE.Vector3(0.4, 1.65, 3.8);
  private keys: Record<string, boolean> = {};
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private isPointerLocked = false;
  private pointerLockSupported = true;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private activeLookTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private lookTouchStartX = 0;
  private lookTouchStartY = 0;
  private lookTouchStartTime = 0;
  private lookTouchMoved = false;
  private lastTouchTimestamp = 0;

  // Held box state
  private heldBox: { productId: ProductId; count: number; maxCount: number } | null = null;
  private heldBoxAnchor = new THREE.Group();
  private heldBoxVisual: THREE.Group | null = null;
  private heldBoxBobTime = 0;

  // Game economy & day cycle
  private hasStarted = false;
  private activeModal: GameHudState['activeModal'] = 'none';
  private balance = 500000;
  private day = 1;
  private minuteOfDay = 480; // 08:00
  private readonly closeMinute = 1200; // 20:00
  private isStoreClosing = false;
  private timeScale: 1 | 3 = 1;
  private dayRevenue = 0;
  private dayExpenses = 0;
  private dayCustomersServed = 0;
  private dayItemsSold = 0;
  private daySummary: DaySummaryData | null = null;
  private editingPriceProduct: ProductId | null = null;
  private storeRating = 4.2;

  private prices: Record<ProductId, number> = {
    milk: PRODUCTS.milk.basePrice,
    bread: PRODUCTS.bread.basePrice,
    coffee: PRODUCTS.coffee.basePrice,
    juice: PRODUCTS.juice.basePrice,
    cereal: PRODUCTS.cereal.basePrice,
  };

  // World entities
  private colliders: AABB[] = [];
  private interactables: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private shelfSlots: ShelfSlotRef[] = [];
  private crates: CrateEntity[] = [];
  private checkoutRig!: CheckoutRig;
  private doorSignCanvas!: HTMLCanvasElement;
  private doorSignTexture!: THREE.CanvasTexture;
  private clockHourHand: THREE.Object3D | null = null;
  private clockMinuteHand: THREE.Object3D | null = null;
  private customers: CustomerEntity[] = [];
  private customerSpawnTimer = 4;
  private nextCrateId = 1;
  private nextCustomerId = 1;

  // Active checkout session
  private activeCustomer: CustomerEntity | null = null;
  private beltItems: CheckoutBeltItem[] = [];
  private cashDrawerBounce = 0;

  // Hover & Toast
  private currentHover: HoverTarget | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private hudSyncAccumulator = 0;
  private autoSaveAccumulator = 0;
  private hudDirty = true;
  private hasSavedProgress = false;
  private readonly storageKey = 'toko_segar_3d_save_v1';

  // Door positions & queue waypoints
  private readonly doorOutsidePos = new THREE.Vector3(0, 0, 8.8);
  private readonly doorInsidePos = new THREE.Vector3(0, 0, 5.4);
  private readonly queuePositions = [
    new THREE.Vector3(2.9, 0, 1.55),
    new THREE.Vector3(2.9, 0, 0.5),
    new THREE.Vector3(2.9, 0, -0.55),
    new THREE.Vector3(2.9, 0, -1.6),
    new THREE.Vector3(2.9, 0, -2.65),
  ];

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseUpBound: () => void;
  private handleBlurBound: () => void;
  private handleVisibilityChangeBound: () => void;
  private handleTouchStartBound: (e: TouchEvent) => void;
  private handleTouchMoveBound: (e: TouchEvent) => void;
  private handleTouchEndBound: (e: TouchEvent) => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handlePointerLockChangeBound: () => void;
  private handlePointerLockErrorBound: () => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, onHudUpdate: (state: GameHudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isTouchMode = detectTouchDevice();
    if (this.isTouchMode) {
      this.pointerLockSupported = false;
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
    this.handleBlurBound = this.clearInputs.bind(this);
    this.handleVisibilityChangeBound = this.onVisibilityChange.bind(this);
    this.handleTouchStartBound = this.onTouchStart.bind(this);
    this.handleTouchMoveBound = this.onTouchMove.bind(this);
    this.handleTouchEndBound = this.onTouchEnd.bind(this);
    this.handleContextMenuBound = (e) => e.preventDefault();
    this.handlePointerLockChangeBound = this.onPointerLockChange.bind(this);
    this.handlePointerLockErrorBound = this.onPointerLockError.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.clearInputs();
      this.showToast('Grafis 3D terjeda sementara, memulihkan...');
      this.emitHudState();
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.lastTime = performance.now();
      this.showToast('Grafis 3D berhasil dipulihkan!');
      this.scheduleNextTick();
      this.emitHudState();
    };

    if (!this.initScene()) {
      this.emitHudState();
      return;
    }

    this.initialized = true;
    this.buildStoreEnvironment();
    if (!this.loadProgress()) {
      this.seedStarterStock();
    }
    this.refreshDoorSign();
    if (this.clockHourHand && this.clockMinuteHand) {
      const hours = (this.minuteOfDay / 60) % 12;
      const mins = this.minuteOfDay % 60;
      this.clockHourHand.rotation.z = -(hours / 12) * Math.PI * 2;
      this.clockMinuteHand.rotation.z = -(mins / 60) * Math.PI * 2;
    }
    this.bindEvents();
    this.emitHudState();

    // Avoid synchronous shader compile stalls on mobile GPUs / software GL
    if (!this.isSoftwareGl && !this.isTouchMode) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore non-fatal pre-compile errors; shaders will compile on demand
      }
    }

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private createRendererWithFallback(isMobilePerf: boolean): THREE.WebGLRenderer | null {
    const attempts: THREE.WebGLRendererParameters[] = [
      {
        antialias: !this.isSoftwareGl,
        powerPreference: isMobilePerf ? 'default' : 'high-performance',
      },
      {
        antialias: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      },
    ];

    let lastError: unknown = null;
    for (const opts of attempts) {
      try {
        const renderer = new THREE.WebGLRenderer(opts);
        const gl = renderer.getContext();
        if (!gl || gl.isContextLost()) {
          renderer.dispose();
          continue;
        }
        return renderer;
      } catch (err) {
        lastError = err;
      }
    }

    const msg = lastError instanceof Error ? lastError.message : String(lastError ?? '');
    if (/context loss|blocked/i.test(msg)) {
      this.webglError =
        'Browser memblokir grafis WebGL sementara karena sesi sebelumnya terputus. Tutup lalu buka ulang tab ini atau muat ulang halaman untuk melanjutkan.';
    } else {
      this.webglError =
        'Perangkat atau browser gagal memulai grafis 3D WebGL. Pastikan akselerasi grafis aktif lalu coba muat ulang halaman.';
    }
    return null;
  }

  private initScene(): boolean {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const isMobilePerf = this.isTouchMode;

    const renderer = this.createRendererWithFallback(isMobilePerf);
    if (!renderer) {
      return false;
    }

    this.renderer = renderer;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    const nativeDpr = window.devicePixelRatio || 1;
    this.currentMaxDpr = isMobilePerf ? Math.min(nativeDpr, 1.35) : Math.min(nativeDpr, 2);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : this.currentMaxDpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = isMobilePerf ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.container.appendChild(this.renderer.domElement);

    const maxAniso = isMobilePerf ? 2 : 8;
    this.anisotropy = this.isSoftwareGl
      ? 1
      : Math.min(maxAniso, this.renderer.capabilities.getMaxAnisotropy());
    this.modelFactory = new ModelFactory(this.anisotropy);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdbeafe);
    this.scene.fog = new THREE.Fog(0xdbeafe, 16, 42);

    // Procedural studio IBL for crisp PBR metals & plastics
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const aspect = width / Math.max(1, height);
    const fov = aspect < 0.85 ? 78 : 68;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.08, 70);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    // Held box attached to FPS camera
    this.heldBoxAnchor.position.set(0.36, -0.34, -0.58);
    this.heldBoxAnchor.rotation.set(0.12, -0.25, 0.05);
    this.camera.add(this.heldBoxAnchor);
    this.scene.add(this.camera);

    // Balanced lighting: skip extra per-pixel point lights on mobile to maximize Android FPS
    const hemi = new THREE.HemisphereLight(
      0xeef2f6,
      0x9c8b78,
      isMobilePerf ? 0.78 : 0.62
    );
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6e3, isMobilePerf ? 1.15 : 1.08);
    keyLight.position.set(4, 9, 6);
    keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = isMobilePerf ? 512 : 1024;
    keyLight.shadow.mapSize.width = shadowRes;
    keyLight.shadow.mapSize.height = shadowRes;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 10;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    if (!isMobilePerf) {
      const fillLight = new THREE.PointLight(0xffeed6, 8, 18, 1.5);
      fillLight.position.set(-2.5, 3.1, -1.5);
      this.scene.add(fillLight);

      const checkoutLight = new THREE.PointLight(0xfef3c7, 8, 13, 1.5);
      checkoutLight.position.set(3.4, 3.1, 2.5);
      this.scene.add(checkoutLight);
    }

    this.raycaster.far = 3.8;
    return true;
  }

  private buildStoreEnvironment() {
    // 1. Warm sandstone-terrazzo tiled interior floor (15m x 13m) with soft satin matte finish
    const floorTex = createCeramicTileTexture(this.anisotropy);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 13),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.44,
        metalness: 0.03,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Outdoor sidewalk & road beyond entrance
    const sidewalk = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 18),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 })
    );
    sidewalk.rotation.x = -Math.PI / 2;
    sidewalk.position.set(0, -0.02, 15.5);
    sidewalk.receiveShadow = true;
    this.scene.add(sidewalk);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 10),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.015, 16);
    this.scene.add(road);

    // Stylized outdoor trees outside front window
    [-6.5, 6.5].forEach((tx) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 1.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
      );
      trunk.position.y = 0.8;
      tree.add(trunk);

      const crown1 = new THREE.Mesh(
        new THREE.ConeGeometry(1.1, 1.8, 7),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 })
      );
      crown1.position.y = 2.1;
      tree.add(crown1);

      const crown2 = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 1.4, 7),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 })
      );
      crown2.position.y = 2.9;
      tree.add(crown2);

      tree.position.set(tx, 0, 9.6);
      this.scene.add(tree);
    });

    // Rich outdoor storefront awning, planters, bench, streetlamp, road markings & neighborhood buildings
    this.scene.add(this.modelFactory.createOutdoorStorefront());

    // 2. Interior Walls, Baseboard Molding & Ceiling
    const wallTex = createWallTexture(this.anisotropy);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.78,
    });
    const baseboardMat = new THREE.MeshStandardMaterial({
      color: 0x292524,
      roughness: 0.6,
      metalness: 0.15,
    });

    // Back wall (Z = -6.5) + baseboard
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.6, 0.2), wallMat);
    backWall.position.set(0, 1.8, -6.5);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.12, 0.05), baseboardMat);
    backBaseboard.position.set(0, 0.06, -6.38);
    this.scene.add(backBaseboard);

    // Left wall (X = -7.5) + baseboard
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 13.2), wallMat);
    leftWall.position.set(-7.5, 1.8, 0);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const leftBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 13.0), baseboardMat);
    leftBaseboard.position.set(-7.38, 0.06, 0);
    this.scene.add(leftBaseboard);

    // Right wall (X = +7.5) + baseboard
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 13.2), wallMat);
    rightWall.position.set(7.5, 1.8, 0);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    const rightBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 13.0), baseboardMat);
    rightBaseboard.position.set(7.38, 0.06, 0);
    this.scene.add(rightBaseboard);

    // Front wall with glass windows & centered entrance opening (X in [-1.3, +1.3])
    const frontLeftWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.0, 0.2), wallMat);
    frontLeftWall.position.set(-4.4, 0.5, 6.5);
    this.scene.add(frontLeftWall);

    const frontRightWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.0, 0.2), wallMat);
    frontRightWall.position.set(4.4, 0.5, 6.5);
    this.scene.add(frontRightWall);

    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.9, 0.24), wallMat);
    frontHeader.position.set(0, 3.15, 6.5);
    this.scene.add(frontHeader);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.22,
      depthWrite: false,
    });
    const glassLeft = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.7, 0.05), glassMat);
    glassLeft.position.set(-4.4, 1.85, 6.5);
    this.scene.add(glassLeft);

    const glassRight = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.7, 0.05), glassMat);
    glassRight.position.set(4.4, 1.85, 6.5);
    this.scene.add(glassRight);

    // Aluminum window mullions & sill trims for architectural storefront framing
    const mullionMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.7,
    });
    [-5.4, -3.4, 3.4, 5.4].forEach((mx) => {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.72, 0.14), mullionMat);
      vBar.position.set(mx, 1.85, 6.5);
      this.scene.add(vBar);
    });
    [-4.4, 4.4].forEach((sx) => {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(6.15, 0.07, 0.26), mullionMat);
      sill.position.set(sx, 1.02, 6.5);
      this.scene.add(sill);

      const transom = new THREE.Mesh(new THREE.BoxGeometry(6.15, 0.07, 0.16), mullionMat);
      transom.position.set(sx, 2.35, 6.5);
      this.scene.add(transom);
    });

    // Opening hours decal on front-left glass window
    const hoursTex = createWindowHoursDecalTexture(this.anisotropy);
    const hoursDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.62),
      new THREE.MeshStandardMaterial({ map: hoursTex, roughness: 0.35, side: THREE.DoubleSide })
    );
    hoursDecal.position.set(-2.2, 1.66, 6.45);
    this.scene.add(hoursDecal);

    // Entrance door frame + BUKA sign
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.35,
      metalness: 0.3,
    });
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.26), frameMat);
    pillarL.position.set(-1.32, 1.375, 6.5);
    const pillarR = pillarL.clone();
    pillarR.position.x = 1.32;
    this.scene.add(pillarL, pillarR);

    const entranceSignTex = createSignTexture(
      'TOKO SEGAR',
      'Pintu Masuk & Keluar',
      '#15803d',
      '#ffffff',
      this.anisotropy
    );
    const entranceSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.52, 0.08),
      new THREE.MeshStandardMaterial({ map: entranceSignTex, roughness: 0.4 })
    );
    entranceSign.position.set(0, 2.98, 6.4);
    this.scene.add(entranceSign);

    // Hanging Interactive BUKA / TUTUP Door Sign inside entrance right glass
    this.doorSignCanvas = document.createElement('canvas');
    this.doorSignCanvas.width = 512;
    this.doorSignCanvas.height = 280;
    drawOpenClosedSignCanvas(this.doorSignCanvas, !this.isStoreClosing);
    this.doorSignTexture = new THREE.CanvasTexture(this.doorSignCanvas);
    this.doorSignTexture.colorSpace = THREE.SRGBColorSpace;
    this.doorSignTexture.anisotropy = this.anisotropy;

    const doorSignGroup = new THREE.Group();
    doorSignGroup.position.set(1.78, 1.56, 6.32);
    doorSignGroup.rotation.y = -0.14;

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.46, 0.036),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.3 })
    );
    signBoard.userData = { interactType: 'door_sign' };
    doorSignGroup.add(signBoard);

    const signFaceMat = new THREE.MeshStandardMaterial({
      map: this.doorSignTexture,
      roughness: 0.35,
    });
    const innerFace = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.41), signFaceMat);
    innerFace.position.z = -0.02;
    innerFace.rotation.y = Math.PI;
    innerFace.userData = { interactType: 'door_sign' };
    doorSignGroup.add(innerFace);

    const outerFace = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.41), signFaceMat);
    outerFace.position.z = 0.02;
    outerFace.userData = { interactType: 'door_sign' };
    doorSignGroup.add(outerFace);

    const cordMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 });
    [-0.28, 0.28].forEach((cx) => {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), cordMat);
      cord.position.set(cx, 0.42, 0);
      doorSignGroup.add(cord);
    });

    this.scene.add(doorSignGroup);
    this.interactables.push(signBoard, innerFace);

    // Ceiling, Warm Wood Structural Beams & Soft Warm LED Luminaires
    const ceilingTex = createCeilingTexture(this.anisotropy);
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(15.2, 13.2),
      new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.92 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.6;
    this.scene.add(ceiling);

    const beamMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.75 });
    [-4.3, -1.3, 1.7, 4.7].forEach((bz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.14, 0.18), beamMat);
      beam.position.set(0, 3.53, bz);
      this.scene.add(beam);
    });

    const fixtureFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.65,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xfff7ed,
      emissive: 0xfde68a,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    [
      [-3.2, -2.5],
      [2.2, -2.5],
      [-3.2, 2.0],
      [2.2, 2.0],
    ].forEach(([lx, lz]) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.08, 0.68), fixtureFrameMat);
      housing.position.set(lx, 3.56, lz);
      this.scene.add(housing);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.03, 0.54), ledMat);
      panel.position.set(lx, 3.52, lz);
      this.scene.add(panel);
    });

    // Hanging Aisle Directional Banner near Center Aisle
    const aisleBannerTex = createSignTexture(
      'SEMBAKO & SARAPAN',
      'Kualitas Segar · Harga Jujur',
      '#15803d',
      '#fef9c3',
      this.anisotropy
    );
    const aisleBannerGroup = new THREE.Group();
    aisleBannerGroup.position.set(-0.9, 2.86, -1.9);
    const aisleFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.34, 0.44, 0.04),
      fixtureFrameMat
    );
    aisleBannerGroup.add(aisleFrame);
    const aisleFaceMat = new THREE.MeshStandardMaterial({ map: aisleBannerTex, roughness: 0.4 });
    const aisleFront = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.38), aisleFaceMat);
    aisleFront.position.z = 0.022;
    aisleBannerGroup.add(aisleFront);
    const aisleBack = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.38), aisleFaceMat);
    aisleBack.position.z = -0.022;
    aisleBack.rotation.y = Math.PI;
    aisleBannerGroup.add(aisleBack);
    [-0.95, 0.95].forEach((rx) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.65, 6), cordMat);
      rod.position.set(rx, 0.52, 0);
      aisleBannerGroup.add(rod);
    });
    this.scene.add(aisleBannerGroup);

    // 3. Warehouse / Delivery Drop Zone Floor Marking + Detailed Rolling Shutter
    const zoneCanvas = document.createElement('canvas');
    zoneCanvas.width = 512;
    zoneCanvas.height = 512;
    const zctx = zoneCanvas.getContext('2d')!;
    zctx.fillStyle = '#fef3c7';
    zctx.fillRect(0, 0, 512, 512);
    zctx.strokeStyle = '#d97706';
    zctx.lineWidth = 20;
    zctx.setLineDash([28, 16]);
    zctx.strokeRect(16, 16, 480, 480);
    zctx.fillStyle = '#92400e';
    zctx.font = '700 38px "Outfit", sans-serif';
    zctx.textAlign = 'center';
    zctx.fillText('AREA GUDANG', 256, 236);
    zctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    zctx.fillText('Kotak Stok Masuk', 256, 286);

    const zoneTex = new THREE.CanvasTexture(zoneCanvas);
    zoneTex.colorSpace = THREE.SRGBColorSpace;
    zoneTex.anisotropy = this.anisotropy;
    const zoneFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 2.4),
      new THREE.MeshStandardMaterial({
        map: zoneTex,
        roughness: 0.7,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    zoneFloor.rotation.x = -Math.PI / 2;
    zoneFloor.position.set(-5.2, 0.012, 4.1);
    this.scene.add(zoneFloor);

    // Multi-part Warehouse Rolling Shutter Door on left wall
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.55 });
    const shutterTrackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 2.0), shutterMat);
    shutter.position.set(-7.38, 1.225, 4.1);
    this.scene.add(shutter);

    // Horizontal rolling door ribs & side rails (shared slat geometry)
    const slatGeo = new THREE.BoxGeometry(0.03, 0.05, 1.94);
    for (let sy = 0.25; sy < 2.35; sy += 0.22) {
      const slat = new THREE.Mesh(slatGeo, shutterTrackMat);
      slat.position.set(-7.32, sy, 4.1);
      this.scene.add(slat);
    }
    [3.08, 5.12].forEach((tz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.52, 0.08), shutterTrackMat);
      rail.position.set(-7.36, 1.26, tz);
      this.scene.add(rail);
    });
    const shutterHeaderTex = createSignTexture('GUDANG STOK', 'Pintu Bongkar Muat', '#d97706', '#ffffff', this.anisotropy);
    const shutterHeader = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.3),
      new THREE.MeshStandardMaterial({ map: shutterHeaderTex, roughness: 0.45 })
    );
    shutterHeader.position.set(-7.35, 2.68, 4.1);
    shutterHeader.rotation.y = Math.PI / 2;
    this.scene.add(shutterHeader);

    // Fire Extinguisher (APAR) + Hand Trolley beside warehouse
    const apar = this.modelFactory.createFireExtinguisher();
    apar.position.set(-7.22, 0.72, 2.52);
    this.scene.add(apar);

    const trolley = this.modelFactory.createWarehouseTrolley();
    trolley.position.set(-6.98, 0, 1.65);
    trolley.rotation.y = Math.PI / 2;
    this.scene.add(trolley);
    this.colliders.push({
      minX: -7.42,
      maxX: -6.54,
      minZ: 1.28,
      maxZ: 2.02,
    });

    // 4. Three Display Shelves (each 3.2m x 0.72m)
    const shelfPlacements = [
      { x: -3.2, z: -3.6, label: 'RAK 1 · MINUMAN' },
      { x: 1.4, z: -3.6, label: 'RAK 2 · SARAPAN' },
      { x: -3.2, z: -0.2, label: 'RAK 3 · HARIAN' },
    ];

    shelfPlacements.forEach((cfg, idx) => {
      const { group, slots } = this.modelFactory.createShelfUnit(idx);
      group.position.set(cfg.x, 0, cfg.z);
      this.scene.add(group);

      // Register slots & raycast targets
      slots.forEach((s) => {
        this.shelfSlots.push(s);
        this.interactables.push(s.hitMesh, s.priceTagMesh);
      });

      // Aisle header sign on canopy
      const signTex = createSignTexture(
        cfg.label,
        'Klik Kiri Isi · [E] Ubah Harga',
        '#15803d',
        '#ffffff',
        this.anisotropy
      );
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 0.24),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
      );
      sign.position.set(cfg.x, 2.2, cfg.z + 0.37);
      this.scene.add(sign);

      // Collider
      this.colliders.push({
        minX: cfg.x - 1.65,
        maxX: cfg.x + 1.65,
        minZ: cfg.z - 0.42,
        maxZ: cfg.z + 0.42,
      });
    });

    // 5. Checkout Counter
    this.checkoutRig = this.modelFactory.createCheckoutCounter();
    this.checkoutRig.group.position.set(3.4, 0, 2.8);
    this.scene.add(this.checkoutRig.group);
    this.interactables.push(
      this.checkoutRig.cashDrawerMesh,
      this.checkoutRig.cardTerminalMesh
    );
    this.colliders.push({
      minX: 3.4 - 1.45,
      maxX: 3.4 + 1.45,
      minZ: 2.8 - 0.52,
      maxZ: 2.8 + 0.52,
    });

    // 6. Computer Desk (Restock Terminal) + Swivel Chair + Corkboard
    const { group: deskGroup, monitorMesh } = this.modelFactory.createComputerDesk();
    deskGroup.position.set(5.4, 0, -5.0);
    deskGroup.rotation.y = -0.3;
    this.scene.add(deskGroup);
    this.interactables.push(monitorMesh);
    this.colliders.push({
      minX: 5.4 - 0.85,
      maxX: 5.4 + 0.85,
      minZ: -5.0 - 0.52,
      maxZ: -5.0 + 0.52,
    });

    const chair = this.modelFactory.createOfficeChair();
    chair.position.set(6.55, 0, -4.62);
    chair.rotation.y = -0.75;
    this.scene.add(chair);
    this.colliders.push({ minX: 6.22, maxX: 6.88, minZ: -4.98, maxZ: -4.26 });

    // 7. Storefront & Interior Polish: Chiller, Produce Stand, Ice Cream Freezer, Mats, Posters, Plants, Clock & AC
    const chiller = this.modelFactory.createBeverageChiller();
    chiller.position.set(-3.4, 0, -5.96);
    this.scene.add(chiller);
    this.colliders.push({ minX: -4.66, maxX: -2.14, minZ: -6.45, maxZ: -5.5 });

    const produceStand = this.modelFactory.createProduceStand();
    produceStand.position.set(-6.92, 0, -1.9);
    produceStand.rotation.y = Math.PI / 2;
    this.scene.add(produceStand);
    this.colliders.push({ minX: -7.45, maxX: -6.44, minZ: -3.22, maxZ: -0.58 });

    const freezer = this.modelFactory.createIceCreamFreezer();
    freezer.position.set(6.92, 0, -1.1);
    freezer.rotation.y = -Math.PI / 2;
    this.scene.add(freezer);
    this.colliders.push({ minX: 6.44, maxX: 7.45, minZ: -2.18, maxZ: -0.02 });

    const basketStack = this.modelFactory.createBasketStack();
    basketStack.position.set(-2.15, 0, 5.88);
    this.scene.add(basketStack);
    this.colliders.push({ minX: -2.45, maxX: -1.85, minZ: 5.58, maxZ: 6.18 });

    // Corner potted plants
    const plantBL = this.modelFactory.createIndoorPlant('tall');
    plantBL.position.set(-6.72, 0, -5.75);
    this.scene.add(plantBL);
    this.colliders.push({ minX: -7.1, maxX: -6.34, minZ: -6.15, maxZ: -5.35 });

    const plantFR = this.modelFactory.createIndoorPlant('tall');
    plantFR.position.set(6.78, 0, 5.75);
    this.scene.add(plantFR);
    this.colliders.push({ minX: 6.4, maxX: 7.16, minZ: 5.35, maxZ: 6.15 });

    const plantBR = this.modelFactory.createIndoorPlant('medium');
    plantBR.position.set(6.82, 0, -5.85);
    this.scene.add(plantBR);

    // Welcome mat inside front entrance + anti-fatigue mat behind checkout + queue floor stickers
    const welcomeMat = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 0.92),
      new THREE.MeshStandardMaterial({
        map: createWelcomeMatTexture(this.anisotropy),
        roughness: 0.92,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    welcomeMat.rotation.x = -Math.PI / 2;
    welcomeMat.position.set(0, 0.014, 5.65);
    this.scene.add(welcomeMat);

    const cashierMat = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.72),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.95,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    cashierMat.rotation.x = -Math.PI / 2;
    cashierMat.position.set(3.4, 0.013, 3.82);
    this.scene.add(cashierMat);

    const queueDecalTex = createQueueDecalTexture(this.anisotropy);
    const queueDecalMat = new THREE.MeshStandardMaterial({
      map: queueDecalTex,
      transparent: true,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    [1.55, 0.45].forEach((qz) => {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), queueDecalMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(2.9, 0.014, qz);
      this.scene.add(decal);
    });

    // Wall-mounted Split AC + Analog Clock + Corkboard + Promo Posters
    const ac = this.modelFactory.createAcUnit();
    ac.position.set(0.15, 2.98, -6.26);
    this.scene.add(ac);

    const clock = this.modelFactory.createWallClock();
    clock.group.position.set(2.55, 2.6, -6.37);
    this.scene.add(clock.group);
    this.clockHourHand = clock.hourHand;
    this.clockMinuteHand = clock.minuteHand;

    const frameBoardMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
    const corkboardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.84, 0.05), frameBoardMat);
    corkboardFrame.position.set(5.4, 2.42, -6.37);
    this.scene.add(corkboardFrame);
    const corkboard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.22, 0.74),
      new THREE.MeshStandardMaterial({ map: createCorkboardTexture(this.anisotropy), roughness: 0.85 })
    );
    corkboard.position.set(5.4, 2.42, -6.34);
    this.scene.add(corkboard);

    const posterDefs = [
      {
        x: -0.35,
        y: 1.88,
        z: -6.36,
        rotY: 0,
        badge: 'PROMO PAGI',
        title: 'SUSU & ROTI',
        subtitle: 'Segar Setiap Hari',
        accent: '#15803d',
        bg: '#f0fdf4',
      },
      {
        x: 7.36,
        y: 1.9,
        z: 1.45,
        rotY: -Math.PI / 2,
        badge: 'HEMAT',
        title: 'KOPI PILIHAN',
        subtitle: 'Aroma Nusantara',
        accent: '#b45309',
        bg: '#fffbeb',
      },
      {
        x: 7.36,
        y: 1.9,
        z: -3.45,
        rotY: -Math.PI / 2,
        badge: 'BARU!',
        title: 'ES KRIM DINGIN',
        subtitle: 'Manis & Menyegarkan',
        accent: '#0284c7',
        bg: '#f0f9ff',
      },
    ];
    const posterBorderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.3 });
    posterDefs.forEach((p) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(p.x, p.y, p.z);
      pGroup.rotation.y = p.rotY;

      const backing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.1, 0.03), posterBorderMat);
      pGroup.add(backing);

      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 1.02),
        new THREE.MeshStandardMaterial({
          map: createPromoPosterTexture(p.badge, p.title, p.subtitle, p.accent, p.bg, this.anisotropy),
          roughness: 0.45,
        })
      );
      face.position.z = 0.017;
      pGroup.add(face);
      this.scene.add(pGroup);
    });
  }

  private seedStarterStock() {
    // Give starter stocked items on Shelf 0 & 1 so store is immediately lively
    this.placeItemOnSlot(this.shelfSlots[0], 'milk', 3);
    this.placeItemOnSlot(this.shelfSlots[6], 'bread', 3);
    this.placeItemOnSlot(this.shelfSlots[7], 'coffee', 2);

    // Spawn 3 starter wholesale boxes in the warehouse drop zone
    this.spawnCrate('milk');
    this.spawnCrate('bread');
    this.spawnCrate('juice');
  }

  public spawnCrate(
    productId: ProductId,
    options?: { count?: number; x?: number; y?: number; z?: number; rotY?: number }
  ) {
    const def = PRODUCTS[productId];
    const count = options?.count ?? def.itemsPerBox;
    const group = this.modelFactory.createCrateMesh(productId, count);

    // Find first unoccupied grid slot inside warehouse drop zone (-6.1..-4.2, +3.3..+4.9)
    let slotIdx = 0;
    let autoX = -5.9;
    let autoY = 0;
    let autoZ = 3.45;
    let autoRotY = 0;
    if (options?.x === undefined) {
      while (slotIdx < 36) {
        const col = slotIdx % 3;
        const row = Math.floor(slotIdx / 3) % 3;
        const stackY = Math.floor(slotIdx / 9) * 0.38;
        const cx = -5.9 + col * 0.72;
        const cz = 3.45 + row * 0.65;
        const occupied = this.crates.some(
          (c) =>
            Math.abs(c.group.position.x - cx) < 0.35 &&
            Math.abs(c.group.position.z - cz) < 0.35 &&
            Math.abs(c.group.position.y - stackY) < 0.2
        );
        if (!occupied) {
          autoX = cx;
          autoY = stackY;
          autoZ = cz;
          autoRotY = ((slotIdx * 37) % 14 - 7) * 0.02;
          break;
        }
        slotIdx++;
      }
      if (slotIdx >= 36) {
        autoX = -5.9 + (this.crates.length % 3) * 0.72;
        autoY = Math.floor(this.crates.length / 9) * 0.38;
        autoZ = 3.45 + (Math.floor(this.crates.length / 3) % 3) * 0.65;
      }
    }

    const x = options?.x ?? autoX;
    const y = options?.y ?? autoY;
    const z = options?.z ?? autoZ;
    group.position.set(x, y, z);
    group.rotation.y = options?.rotY ?? autoRotY;

    const id = `crate_${this.nextCrateId++}`;
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.42, 0.5),
      this.modelFactory.getHiddenHitMat()
    );
    hitMesh.position.y = 0.21;
    hitMesh.userData = { interactType: 'crate', crateId: id };
    group.add(hitMesh);

    this.scene.add(group);
    this.interactables.push(hitMesh);

    this.crates.push({
      id,
      productId,
      count,
      maxCount: def.itemsPerBox,
      group,
      hitMesh,
    });
    this.hudDirty = true;
  }

  private refreshCrateVisual(crate: CrateEntity) {
    const itemsGroup = crate.group.getObjectByName('crateItems');
    if (!itemsGroup) return;
    while (itemsGroup.children.length > 0) {
      itemsGroup.remove(itemsGroup.children[0]);
    }
    const maxDisplay = Math.min(crate.count, 6);
    for (let i = 0; i < maxDisplay; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const prod = this.modelFactory.createProductMesh(crate.productId, 0.8);
      prod.position.set((col - 1) * 0.15, 0.03, (row - 0.5) * 0.15);
      itemsGroup.add(prod);
    }
  }

  private placeItemOnSlot(slot: ShelfSlotRef, productId: ProductId, amount = 1): boolean {
    if (slot.productId && slot.productId !== productId && slot.count > 0) {
      return false;
    }
    if (slot.count >= slot.maxCount) return false;

    slot.productId = productId;
    const added = Math.min(amount, slot.maxCount - slot.count);
    for (let i = 0; i < added; i++) {
      const anchor = slot.itemAnchors[slot.count];
      const itemMesh = this.modelFactory.createProductMesh(productId, 1.0);
      itemMesh.position.copy(anchor);
      slot.group.add(itemMesh);
      slot.itemMeshes.push(itemMesh);
      slot.count++;
    }

    this.refreshSlotPriceTag(slot);
    this.hudDirty = true;
    return true;
  }

  private removeOneItemFromSlot(slot: ShelfSlotRef): ProductId | null {
    if (!slot.productId || slot.count <= 0) return null;
    const pid = slot.productId;
    const mesh = slot.itemMeshes.pop();
    if (mesh) {
      slot.group.remove(mesh);
    }
    slot.count--;
    if (slot.count === 0) {
      slot.productId = null;
    }
    this.refreshSlotPriceTag(slot);
    this.hudDirty = true;
    return pid;
  }

  private refreshSlotPriceTag(slot: ShelfSlotRef) {
    const prod = slot.productId ? PRODUCTS[slot.productId] : null;
    const price = slot.productId ? this.prices[slot.productId] : 0;
    drawPriceTagCanvas(slot.priceCanvas, prod, price, slot.count);
    slot.priceTexture.needsUpdate = true;
  }

  private updateHeldBoxVisual() {
    while (this.heldBoxAnchor.children.length > 0) {
      this.heldBoxAnchor.remove(this.heldBoxAnchor.children[0]);
    }
    this.heldBoxVisual = null;
    if (!this.heldBox) return;

    const visual = this.modelFactory.createCrateMesh(this.heldBox.productId, this.heldBox.count);
    visual.scale.setScalar(0.58);
    // Remove contact shadow on held box
    visual.children.forEach((c) => {
      if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshBasicMaterial && c.material.transparent) {
        c.visible = false;
      }
    });
    this.heldBoxAnchor.add(visual);
    this.heldBoxVisual = visual;
  }

  private handleBeforeUnloadBound = () => {
    if (this.hasStarted) {
      this.saveProgress();
    }
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    window.addEventListener('beforeunload', this.handleBeforeUnloadBound);
    document.addEventListener('visibilitychange', this.handleVisibilityChangeBound);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDownBound);
    this.renderer.domElement.addEventListener('touchstart', this.handleTouchStartBound, { passive: false });
    this.renderer.domElement.addEventListener('touchmove', this.handleTouchMoveBound, { passive: false });
    this.renderer.domElement.addEventListener('touchend', this.handleTouchEndBound, { passive: false });
    this.renderer.domElement.addEventListener('touchcancel', this.handleTouchEndBound, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenuBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    document.addEventListener('pointerlockerror', this.handlePointerLockErrorBound);
  }

  private clearInputs() {
    this.keys = {};
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.isDraggingLook = false;
    this.activeLookTouchId = null;
  }

  private onVisibilityChange() {
    if (document.hidden) {
      this.clearInputs();
      if (this.hasStarted) {
        this.saveProgress();
      }
    } else {
      this.lastTime = performance.now();
    }
  }

  private disposeEphemeralObject(root: THREE.Object3D) {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!obj.geometry.userData.shared) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => {
            if (!m.userData.shared) m.dispose();
          });
        } else if (!obj.material.userData.shared) {
          obj.material.dispose();
        }
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }

  public saveProgress() {
    try {
      const payload: SavedStoreState = {
        version: 1,
        balance: this.balance,
        day: this.day,
        minuteOfDay: this.minuteOfDay,
        isStoreClosing: this.isStoreClosing,
        storeRating: this.storeRating,
        dayRevenue: this.dayRevenue,
        dayExpenses: this.dayExpenses,
        dayCustomersServed: this.dayCustomersServed,
        dayItemsSold: this.dayItemsSold,
        prices: { ...this.prices },
        shelfSlots: this.shelfSlots.map((s) => ({
          shelfIndex: s.shelfIndex,
          slotIndex: s.slotIndex,
          productId: s.productId,
          count: s.count,
        })),
        crates: this.crates.map((c) => ({
          productId: c.productId,
          count: c.count,
          x: c.group.position.x,
          y: c.group.position.y,
          z: c.group.position.z,
          rotY: c.group.rotation.y,
        })),
        heldBox: this.heldBox ? { ...this.heldBox } : null,
      };
      localStorage.setItem(this.storageKey, JSON.stringify(payload));
      this.hasSavedProgress = true;
    } catch {
      // Ignore storage quota or private mode failures
    }
  }

  private loadProgress(): boolean {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return false;
      const data = JSON.parse(raw) as Partial<SavedStoreState>;
      if (!data || data.version !== 1 || typeof data.balance !== 'number') {
        return false;
      }

      this.balance = Math.max(0, data.balance);
      this.day = typeof data.day === 'number' && data.day >= 1 ? data.day : 1;
      this.minuteOfDay =
        typeof data.minuteOfDay === 'number'
          ? THREE.MathUtils.clamp(data.minuteOfDay, 480, this.closeMinute)
          : 480;
      this.isStoreClosing = Boolean(data.isStoreClosing) || this.minuteOfDay >= this.closeMinute;
      this.storeRating =
        typeof data.storeRating === 'number'
          ? THREE.MathUtils.clamp(data.storeRating, 1.0, 5.0)
          : 4.2;
      this.dayRevenue = typeof data.dayRevenue === 'number' ? data.dayRevenue : 0;
      this.dayExpenses = typeof data.dayExpenses === 'number' ? data.dayExpenses : 0;
      this.dayCustomersServed =
        typeof data.dayCustomersServed === 'number' ? data.dayCustomersServed : 0;
      this.dayItemsSold = typeof data.dayItemsSold === 'number' ? data.dayItemsSold : 0;

      if (data.prices) {
        PRODUCT_LIST.forEach((def) => {
          const val = data.prices?.[def.id];
          if (typeof val === 'number' && Number.isFinite(val)) {
            this.prices[def.id] = THREE.MathUtils.clamp(val, def.minPrice, def.maxPrice);
          }
        });
      }

      if (Array.isArray(data.shelfSlots)) {
        data.shelfSlots.forEach((savedSlot) => {
          const slot = this.findSlot(savedSlot.shelfIndex, savedSlot.slotIndex);
          if (
            slot &&
            savedSlot.productId &&
            savedSlot.productId in PRODUCTS &&
            savedSlot.count > 0
          ) {
            this.placeItemOnSlot(slot, savedSlot.productId, savedSlot.count);
          }
        });
      }

      if (Array.isArray(data.crates)) {
        data.crates.forEach((savedCrate) => {
          if (savedCrate.productId in PRODUCTS && savedCrate.count > 0) {
            this.spawnCrate(savedCrate.productId, {
              count: savedCrate.count,
              x: savedCrate.x,
              y: savedCrate.y,
              z: savedCrate.z,
              rotY: savedCrate.rotY,
            });
          }
        });
      }

      if (data.heldBox && data.heldBox.productId in PRODUCTS && data.heldBox.count > 0) {
        this.heldBox = {
          productId: data.heldBox.productId,
          count: data.heldBox.count,
          maxCount: PRODUCTS[data.heldBox.productId].itemsPerBox,
        };
        this.updateHeldBoxVisual();
      }

      this.hasSavedProgress = true;
      return true;
    } catch {
      return false;
    }
  }

  public openPauseMenu() {
    if (!this.hasStarted || this.activeModal === 'summary') return;
    soundFX.playClick();
    this.clearInputs();
    this.saveProgress();
    this.activeModal = 'paused';
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.hudDirty = true;
    this.emitHudState();
  }

  public resetStore() {
    try {
      localStorage.removeItem(this.storageKey);
    } catch {
      // ignore
    }

    // Clear active checkout items
    this.beltItems.forEach((item) => {
      this.checkoutRig.group.remove(item.mesh);
      this.disposeEphemeralObject(item.mesh);
      const idx = this.interactables.indexOf(item.hitMesh);
      if (idx !== -1) this.interactables.splice(idx, 1);
    });
    this.beltItems = [];
    this.activeCustomer = null;

    // Clear all NPC customers
    this.customers.forEach((cust) => {
      this.scene.remove(cust.parts.group);
      cust.parts.reactionTexture.dispose();
      this.disposeEphemeralObject(cust.parts.group);
    });
    this.customers = [];

    // Clear all shelf slots
    this.shelfSlots.forEach((slot) => {
      while (slot.itemMeshes.length > 0) {
        const m = slot.itemMeshes.pop()!;
        slot.group.remove(m);
        this.disposeEphemeralObject(m);
      }
      slot.count = 0;
      slot.productId = null;
      this.refreshSlotPriceTag(slot);
    });

    // Clear all crates
    this.crates.forEach((crate) => {
      this.scene.remove(crate.group);
      this.disposeEphemeralObject(crate.group);
      const idx = this.interactables.indexOf(crate.hitMesh);
      if (idx !== -1) this.interactables.splice(idx, 1);
    });
    this.crates = [];

    // Clear held box
    this.heldBox = null;
    this.updateHeldBoxVisual();

    // Reset economy, prices, time, and player position
    this.balance = 500000;
    this.day = 1;
    this.minuteOfDay = 480;
    this.isStoreClosing = false;
    this.timeScale = 1;
    this.dayRevenue = 0;
    this.dayExpenses = 0;
    this.dayCustomersServed = 0;
    this.dayItemsSold = 0;
    this.daySummary = null;
    this.storeRating = 4.2;
    this.customerSpawnTimer = 4;
    this.hasSavedProgress = false;

    PRODUCT_LIST.forEach((def) => {
      this.prices[def.id] = def.basePrice;
    });

    this.playerPos.set(0.4, 1.65, 3.8);
    this.yaw = 0;
    this.pitch = -0.05;
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    this.seedStarterStock();
    this.refreshPosScreen();
    this.refreshDoorSign();
    this.saveProgress();

    this.activeModal = 'none';
    this.requestLock();
    soundFX.playDoorChime();
    this.showToast('Toko direset! Memulai ulang dari Hari ke-1.');
    this.hudDirty = true;
    this.emitHudState();
  }

  public startGame() {
    this.hasStarted = true;
    this.activeModal = 'none';
    soundFX.unlock();
    if (!this.isTouchMode) {
      this.requestLock();
    }
    soundFX.playClick();
    this.hudDirty = true;
    this.emitHudState();
  }

  public setTouchMove(x: number, z: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public triggerPrimaryAction() {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    soundFX.unlock();
    this.handlePrimaryAction();
  }

  public triggerSecondaryAction() {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    soundFX.unlock();
    this.handleInteractSecondary();
  }

  public triggerDropBox() {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    soundFX.unlock();
    this.dropHeldBox();
  }

  public requestLock() {
    if (this.isTouchMode || !this.pointerLockSupported) return;
    try {
      const promise = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          this.pointerLockSupported = false;
        });
      }
    } catch {
      this.pointerLockSupported = false;
    }
  }

  public closeModal(relock = true) {
    this.activeModal = 'none';
    this.editingPriceProduct = null;
    if (relock && this.hasStarted && !this.isTouchMode) {
      this.requestLock();
    }
    this.hudDirty = true;
    this.emitHudState();
  }

  public orderBox(productId: ProductId): boolean {
    const cost = PRODUCTS[productId].wholesaleBoxPrice;
    if (this.balance < cost) {
      soundFX.playError();
      this.showToast('Saldo tidak cukup untuk memesan stok ini!');
      return false;
    }
    this.balance -= cost;
    this.dayExpenses += cost;
    this.spawnCrate(productId);
    soundFX.playPop();
    this.saveProgress();
    this.showToast(`Kotak ${PRODUCTS[productId].shortName} tiba di Area Gudang!`);
    this.hudDirty = true;
    this.emitHudState();
    return true;
  }

  public setProductPrice(productId: ProductId, newPrice: number) {
    const def = PRODUCTS[productId];
    const clamped = Math.max(def.minPrice, Math.min(def.maxPrice, Math.round(newPrice / 500) * 500));
    this.prices[productId] = clamped;
    this.shelfSlots.forEach((slot) => {
      if (slot.productId === productId) {
        this.refreshSlotPriceTag(slot);
      }
    });
    soundFX.playClick();
    this.saveProgress();
    this.showToast(`Harga ${def.shortName} diubah ke ${formatRupiah(clamped)}`);
    this.hudDirty = true;
    this.emitHudState();
  }

  public nextDay() {
    this.day += 1;
    this.minuteOfDay = 480; // 08:00
    this.isStoreClosing = false;
    this.timeScale = 1;
    this.dayRevenue = 0;
    this.dayExpenses = 0;
    this.dayCustomersServed = 0;
    this.dayItemsSold = 0;
    this.daySummary = null;
    this.customerSpawnTimer = 3;
    this.activeModal = 'none';
    this.refreshDoorSign();
    this.saveProgress();
    this.requestLock();
    soundFX.playDoorChime();
    this.showToast(`Hari ke-${this.day} dimulai! Selamat berjualan.`);
    this.hudDirty = true;
    this.emitHudState();
  }

  private refreshDoorSign() {
    if (!this.doorSignCanvas || !this.doorSignTexture) return;
    drawOpenClosedSignCanvas(this.doorSignCanvas, !this.isStoreClosing);
    this.doorSignTexture.needsUpdate = true;
  }

  public toggleDoorSign() {
    if (this.minuteOfDay >= this.closeMinute) {
      soundFX.playError();
      this.showToast('Sudah lewat jam tutup (20:00). Layani pelanggan tersisa untuk tutup buku.');
      return;
    }

    this.isStoreClosing = !this.isStoreClosing;
    this.refreshDoorSign();
    soundFX.playDoorChime();
    this.saveProgress();

    if (this.isStoreClosing) {
      if (this.customers.length === 0 && !this.activeCustomer) {
        this.showToast('Papan diubah ke TUTUP — tekan [T] atau klik Tutup Buku untuk akhiri hari.');
      } else {
        this.showToast('Papan diubah ke TUTUP — tidak ada pelanggan baru yang masuk.');
      }
    } else {
      this.showToast('Papan diubah ke BUKA — toko kembali menerima pelanggan!');
    }

    this.hudDirty = true;
    this.emitHudState();
  }

  public toggleTimeScale() {
    if (!this.hasStarted || this.activeModal === 'summary') return;
    this.timeScale = this.timeScale === 1 ? 3 : 1;
    soundFX.playClick();
    this.showToast(
      this.timeScale === 3
        ? 'Kecepatan waktu 3x aktif — hari berjalan lebih cepat!'
        : 'Kecepatan waktu kembali normal (1x).'
    );
    this.hudDirty = true;
    this.emitHudState();
  }

  public closeDayEarly() {
    if (!this.hasStarted || this.activeModal === 'summary') return;
    if (this.customers.length > 0 || this.activeCustomer) {
      soundFX.playError();
      this.showToast('Layani atau tunggu pelanggan yang masih di toko keluar dahulu!');
      return;
    }
    this.isStoreClosing = true;
    this.refreshDoorSign();
    soundFX.playClick();
    this.triggerEndOfDaySummary();
  }

  public completeCheckoutPayment(method: 'cash' | 'card') {
    if (!this.activeCustomer || this.activeCustomer.phase !== 'paying') return;
    if (!this.beltItems.every((i) => i.scanned)) {
      soundFX.playError();
      this.showToast('Pindai semua barang terlebih dahulu!');
      return;
    }
    if (method !== this.activeCustomer.paymentMethod) {
      soundFX.playError();
      const expected = this.activeCustomer.paymentMethod === 'cash' ? 'Laci Tunai' : 'Mesin EDC Kartu';
      this.showToast(`Pelanggan membayar pakai ${this.activeCustomer.paymentMethod === 'cash' ? 'Tunai' : 'Kartu'} — klik ${expected}!`);
      return;
    }

    if (method === 'cash') {
      // Open Cash Register Drawer UI for interactive change counting
      soundFX.playClick();
      this.clearInputs();
      this.activeModal = 'cash_register';
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      this.hudDirty = true;
      this.emitHudState();
      return;
    }

    this.finalizeActiveCheckout();
  }

  public confirmCashRegisterCheckout() {
    if (!this.activeCustomer || this.activeCustomer.phase !== 'paying') return;
    this.activeModal = 'none';
    this.finalizeActiveCheckout();
    if (this.hasStarted) {
      this.requestLock();
    }
  }

  private finalizeActiveCheckout() {
    if (!this.activeCustomer) return;

    const total = this.beltItems.reduce((acc, item) => acc + item.price, 0);
    this.balance += total;
    this.dayRevenue += total;
    this.dayCustomersServed += 1;
    this.dayItemsSold += this.beltItems.length;

    soundFX.playCashRegister();
    this.cashDrawerBounce = 1;
    this.showToast(`Transaksi selesai! +${formatRupiah(total)}`);

    // Clear belt items
    this.beltItems.forEach((item) => {
      this.checkoutRig.group.remove(item.mesh);
      this.disposeEphemeralObject(item.mesh);
      const idx = this.interactables.indexOf(item.hitMesh);
      if (idx !== -1) this.interactables.splice(idx, 1);
    });
    this.beltItems = [];

    // Release customer to leave with happy reaction
    const leavingCust = this.activeCustomer;
    this.showCustomerReaction(leavingCust, 'Terima kasih!', 'good', 0.04);
    leavingCust.phase = 'leaving';
    leavingCust.parts.statusMesh.visible = false;
    leavingCust.waypoints = [
      new THREE.Vector3(1.8, 0, 2.2),
      this.doorInsidePos.clone(),
      this.doorOutsidePos.clone(),
    ];
    this.activeCustomer = null;

    // Advance queue
    this.advanceCustomerQueue();
    this.refreshPosScreen();
    this.saveProgress();
    this.hudDirty = true;
    this.emitHudState();
  }

  public showToast(msg: string) {
    this.toastMessage = msg;
    this.toastTimer = 3.0;
    this.hudDirty = true;
  }

  private onPointerLockChange() {
    const wasLocked = this.isPointerLocked;
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (wasLocked && !this.isPointerLocked && this.hasStarted && this.activeModal === 'none') {
      this.clearInputs();
      this.activeModal = 'paused';
      this.saveProgress();
    }
    this.hudDirty = true;
    this.emitHudState();
  }

  private onPointerLockError() {
    this.pointerLockSupported = false;
    this.isPointerLocked = false;
    this.hudDirty = true;
  }

  private onResize() {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.fov = aspect < 0.85 ? 78 : 68;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const nativeDpr = window.devicePixelRatio || 1;
    const cap = this.isTouchMode ? this.currentMaxDpr : 2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(nativeDpr, cap));
    this.renderer.setSize(w, h);
  }

  private onKeyDown(e: KeyboardEvent) {
    this.keys[e.code] = true;

    if (!this.hasStarted) return;

    if (e.code === 'Escape' && this.activeModal !== 'none' && this.activeModal !== 'summary') {
      this.closeModal(true);
      return;
    }

    if (e.code === 'KeyP') {
      if (this.activeModal === 'paused') {
        this.closeModal(true);
      } else if (this.activeModal === 'none') {
        this.openPauseMenu();
      }
      return;
    }

    if (e.code === 'KeyF') {
      if (this.activeModal === 'none') {
        this.toggleTimeScale();
      }
      return;
    }

    if (e.code === 'KeyT') {
      if (this.activeModal === 'none' && this.isStoreClosing) {
        this.closeDayEarly();
      }
      return;
    }

    if (this.activeModal !== 'none') return;

    if (e.code === 'KeyE') {
      this.handleInteractSecondary();
    } else if (e.code === 'KeyG' || e.code === 'KeyQ') {
      this.dropHeldBox();
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    this.keys[e.code] = false;
  }

  private onMouseMove(e: MouseEvent) {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    if (performance.now() - this.lastTouchTimestamp < 500) return;

    if (this.isPointerLocked) {
      const sensitivity = 0.0022;
      this.yaw -= e.movementX * sensitivity;
      this.pitch -= e.movementY * sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.35, 1.35);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      const sensitivity = 0.004;
      this.yaw -= dx * sensitivity;
      this.pitch -= dy * sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.35, 1.35);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    }
  }

  private onMouseDown(e: MouseEvent) {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    if (performance.now() - this.lastTouchTimestamp < 500) return;
    soundFX.unlock();

    if (e.button === 0) {
      if (!this.isPointerLocked && this.pointerLockSupported && !this.isTouchMode) {
        this.requestLock();
      }
      if (!this.isPointerLocked) {
        this.isDraggingLook = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
      this.handlePrimaryAction();
    } else if (e.button === 2) {
      this.dropHeldBox();
    }
  }

  private onMouseUp() {
    this.isDraggingLook = false;
  }

  private onTouchStart(e: TouchEvent) {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    e.preventDefault();
    this.lastTouchTimestamp = performance.now();
    soundFX.unlock();
    if (!this.isTouchMode) {
      this.isTouchMode = true;
      this.pointerLockSupported = false;
      this.hudDirty = true;
    }

    if (this.activeLookTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.activeLookTouchId = t.identifier;
      this.lastTouchX = t.clientX;
      this.lastTouchY = t.clientY;
      this.lookTouchStartX = t.clientX;
      this.lookTouchStartY = t.clientY;
      this.lookTouchStartTime = performance.now();
      this.lookTouchMoved = false;
    }
  }

  private onTouchMove(e: TouchEvent) {
    if (!this.hasStarted || this.activeModal !== 'none') return;
    e.preventDefault();
    this.lastTouchTimestamp = performance.now();

    if (this.activeLookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeLookTouchId) {
        const dx = t.clientX - this.lastTouchX;
        const dy = t.clientY - this.lastTouchY;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;

        if (
          Math.hypot(t.clientX - this.lookTouchStartX, t.clientY - this.lookTouchStartY) > 10
        ) {
          this.lookTouchMoved = true;
        }

        const sensitivity = 0.0046;
        this.yaw -= dx * sensitivity;
        this.pitch -= dy * sensitivity;
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.35, 1.35);
        this.camera.rotation.set(this.pitch, this.yaw, 0);
        break;
      }
    }
  }

  private onTouchEnd(e: TouchEvent) {
    if (this.activeLookTouchId === null) return;
    this.lastTouchTimestamp = performance.now();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.activeLookTouchId) {
        this.activeLookTouchId = null;
        if (
          this.hasStarted &&
          this.activeModal === 'none' &&
          !this.lookTouchMoved &&
          performance.now() - this.lookTouchStartTime < 260
        ) {
          const rect = this.renderer.domElement.getBoundingClientRect();
          _tapNDC.x = ((t.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          _tapNDC.y = -((t.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          const tapped = this.raycastHoverTarget(_tapNDC, 4.4);
          if (tapped) {
            this.handlePrimaryAction(tapped);
          } else if (this.currentHover) {
            this.handlePrimaryAction(this.currentHover);
          }
        }
        break;
      }
    }
  }

  private handlePrimaryAction(targetOverride?: HoverTarget | null) {
    const target = targetOverride ?? this.currentHover;
    if (!target) return;

    switch (target.type) {
      case 'crate': {
        if (this.heldBox) {
          soundFX.playError();
          this.showToast('Tangan penuh! Tekan [G] atau Klik Kanan untuk taruh kotak.');
          return;
        }
        const crateIdx = this.crates.findIndex((c) => c.id === target.crateId);
        if (crateIdx === -1) return;
        const crate = this.crates[crateIdx];
        this.heldBox = {
          productId: crate.productId,
          count: crate.count,
          maxCount: crate.maxCount,
        };
        // Remove crate from world
        this.scene.remove(crate.group);
        this.disposeEphemeralObject(crate.group);
        const intIdx = this.interactables.indexOf(crate.hitMesh);
        if (intIdx !== -1) this.interactables.splice(intIdx, 1);
        this.crates.splice(crateIdx, 1);

        this.updateHeldBoxVisual();
        soundFX.playPickup();
        this.saveProgress();
        this.showToast(`Membawa kotak ${PRODUCTS[this.heldBox.productId].shortName} (${this.heldBox.count} pcs)`);
        this.hudDirty = true;
        break;
      }

      case 'shelf_slot': {
        if (!this.heldBox) {
          const slot = this.findSlot(target.shelfIndex, target.slotIndex);
          if (slot && slot.productId) {
            if (this.isTouchMode) {
              this.openPriceEditorForHover(target);
            } else {
              this.showToast(`Rak ${PRODUCTS[slot.productId].shortName} · Tekan [E] untuk ubah harga.`);
            }
          } else {
            this.showToast('Ambil kotak barang di Area Gudang terlebih dahulu!');
          }
          return;
        }
        const slot = this.findSlot(target.shelfIndex, target.slotIndex);
        if (!slot) return;
        if (slot.productId && slot.productId !== this.heldBox.productId && slot.count > 0) {
          soundFX.playError();
          this.showToast(`Slot ini sudah berisi ${PRODUCTS[slot.productId].shortName}!`);
          return;
        }
        if (slot.count >= slot.maxCount) {
          soundFX.playError();
          this.showToast('Slot rak ini sudah penuh (maks 4 pcs)!');
          return;
        }

        const ok = this.placeItemOnSlot(slot, this.heldBox.productId, 1);
        if (ok) {
          soundFX.playPop();
          this.heldBox.count -= 1;
          if (this.heldBox.count <= 0) {
            this.heldBox = null;
            this.showToast('Semua barang dari kotak telah dipajang!');
          }
          this.updateHeldBoxVisual();
          this.saveProgress();
          this.hudDirty = true;
        }
        break;
      }

      case 'price_tag': {
        this.openPriceEditorForHover(target);
        break;
      }

      case 'computer': {
        this.openComputerModal();
        break;
      }

      case 'checkout_item': {
        const idx = target.checkoutItemIndex;
        if (idx === undefined) return;
        const item = this.beltItems[idx];
        if (!item || item.scanned) return;
        item.scanned = true;
        // Slide item across scanner toward bagging area
        item.targetPos.set(0.38 + idx * 0.16, 0.935, -0.04 + (idx % 2) * 0.12);
        soundFX.playBeep();
        this.refreshPosScreen();

        if (this.beltItems.every((i) => i.scanned) && this.activeCustomer) {
          this.activeCustomer.phase = 'paying';
          const methodText =
            this.activeCustomer.paymentMethod === 'cash'
              ? 'Tunai — Klik Laci Kasir!'
              : 'Kartu — Klik Mesin EDC!';
          this.showToast(`Semua barang dipindai! Pelanggan bayar ${methodText}`);
        }
        this.hudDirty = true;
        break;
      }

      case 'cash_drawer': {
        this.completeCheckoutPayment('cash');
        break;
      }

      case 'card_terminal': {
        this.completeCheckoutPayment('card');
        break;
      }

      case 'door_sign': {
        this.toggleDoorSign();
        break;
      }
    }
  }

  private handleInteractSecondary() {
    if (!this.currentHover) return;
    if (this.currentHover.type === 'computer') {
      this.openComputerModal();
    } else if (
      this.currentHover.type === 'price_tag' ||
      this.currentHover.type === 'shelf_slot'
    ) {
      this.openPriceEditorForHover();
    } else if (this.currentHover.type === 'cash_drawer') {
      this.completeCheckoutPayment('cash');
    } else if (this.currentHover.type === 'card_terminal') {
      this.completeCheckoutPayment('card');
    } else if (this.currentHover.type === 'door_sign') {
      this.toggleDoorSign();
    }
  }

  private openComputerModal() {
    soundFX.playClick();
    this.clearInputs();
    this.activeModal = 'computer';
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.hudDirty = true;
    this.emitHudState();
  }

  private openPriceEditorForHover(targetOverride?: HoverTarget | null) {
    const target = targetOverride ?? this.currentHover;
    const slot = this.findSlot(target?.shelfIndex, target?.slotIndex);
    if (!slot || !slot.productId) {
      this.showToast('Slot masih kosong — isi barang dulu untuk atur harga.');
      return;
    }
    soundFX.playClick();
    this.clearInputs();
    this.editingPriceProduct = slot.productId;
    this.activeModal = 'price';
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.hudDirty = true;
    this.emitHudState();
  }

  private dropHeldBox() {
    if (!this.heldBox) return;
    // Place held box cleanly in front of player on the floor (clamped inside room)
    _forward.set(0, 0, -1).applyAxisAngle(_upAxis, this.yaw);
    const dropX = THREE.MathUtils.clamp(this.playerPos.x + _forward.x * 1.1, -6.7, 6.7);
    const dropZ = THREE.MathUtils.clamp(this.playerPos.z + _forward.z * 1.1, -5.7, 5.7);

    const group = this.modelFactory.createCrateMesh(this.heldBox.productId, this.heldBox.count);
    group.position.set(dropX, 0, dropZ);
    group.rotation.y = this.yaw;

    const id = `crate_${this.nextCrateId++}`;
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.42, 0.5),
      this.modelFactory.getHiddenHitMat()
    );
    hitMesh.position.y = 0.21;
    hitMesh.userData = { interactType: 'crate', crateId: id };
    group.add(hitMesh);

    this.scene.add(group);
    this.interactables.push(hitMesh);

    this.crates.push({
      id,
      productId: this.heldBox.productId,
      count: this.heldBox.count,
      maxCount: this.heldBox.maxCount,
      group,
      hitMesh,
    });
    this.refreshCrateVisual(this.crates[this.crates.length - 1]);

    this.heldBox = null;
    this.updateHeldBoxVisual();
    soundFX.playPickup();
    this.saveProgress();
    this.hudDirty = true;
  }

  private findSlot(shelfIndex?: number, slotIndex?: number): ShelfSlotRef | undefined {
    if (shelfIndex === undefined || slotIndex === undefined) return undefined;
    return this.shelfSlots.find(
      (s) => s.shelfIndex === shelfIndex && s.slotIndex === slotIndex
    );
  }

  private updatePlayerMovement(delta: number) {
    if (!this.hasStarted || this.activeModal !== 'none') return;

    const keyZ =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const keyX =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    const moveX = THREE.MathUtils.clamp(keyX + this.touchMoveX, -1, 1);
    const moveZ = THREE.MathUtils.clamp(keyZ + this.touchMoveZ, -1, 1);

    if (Math.abs(moveX) < 0.02 && Math.abs(moveZ) < 0.02) {
      // Settle held box bob gently
      this.heldBoxAnchor.position.y = THREE.MathUtils.damp(this.heldBoxAnchor.position.y, -0.34, 10, delta);
      return;
    }

    const inputMag = Math.min(1, Math.hypot(moveX, moveZ));
    const baseSpeed = this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 5.2 : 3.8;
    const speed = baseSpeed * inputMag;

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, moveZ);
    _moveDir.addScaledVector(_right, moveX);
    if (_moveDir.lengthSq() > 0) _moveDir.normalize();

    const stepX = _moveDir.x * speed * delta;
    const stepZ = _moveDir.z * speed * delta;

    // Axis-separated AABB collision resolution for smooth wall/shelf sliding
    const r = 0.38;
    let nextX = THREE.MathUtils.clamp(this.playerPos.x + stepX, -7.4 + r, 7.4 - r);
    if (!this.collidesWithAny(nextX, this.playerPos.z, r)) {
      this.playerPos.x = nextX;
    }

    let nextZ = THREE.MathUtils.clamp(this.playerPos.z + stepZ, -6.4 + r, 6.4 - r);
    if (!this.collidesWithAny(this.playerPos.x, nextZ, r)) {
      this.playerPos.z = nextZ;
    }

    this.camera.position.copy(this.playerPos);

    // Subtle walk bob on held box
    if (this.heldBox) {
      this.heldBoxBobTime += delta * 9 * inputMag;
      this.heldBoxAnchor.position.y = -0.34 + Math.sin(this.heldBoxBobTime) * 0.015;
    }
  }

  private collidesWithAny(x: number, z: number, radius: number): boolean {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private updateRaycaster(delta: number) {
    if (!this.hasStarted || this.activeModal !== 'none') {
      if (this.currentHover !== null) {
        this.currentHover = null;
        this.hudDirty = true;
      }
      return;
    }

    if (this.isTouchMode) {
      this.raycastCooldown -= delta;
      if (this.raycastCooldown > 0) return;
      this.raycastCooldown = 0.045;
    }

    const nextHover = this.raycastHoverTarget(_centerNDC, 3.8);
    const prevKey = this.currentHover ? `${this.currentHover.type}:${this.currentHover.prompt}:${this.currentHover.secondaryPrompt}` : '';
    const nextKey = nextHover ? `${nextHover.type}:${nextHover.prompt}:${nextHover.secondaryPrompt}` : '';
    if (prevKey !== nextKey) {
      this.currentHover = nextHover;
      this.hudDirty = true;
    }
  }

  private raycastHoverTarget(ndc: THREE.Vector2, maxDist = 3.8): HoverTarget | null {
    this.raycaster.far = maxDist;
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    if (hits.length === 0) return null;

    const obj = hits[0].object;
    const data = obj.userData;

    if (data.interactType === 'crate') {
      const crate = this.crates.find((c) => c.id === data.crateId);
      if (crate) {
        const def = PRODUCTS[crate.productId];
        return {
          type: 'crate',
          crateId: crate.id,
          productId: crate.productId,
          prompt: this.isTouchMode
            ? `Ambil Kotak ${def.shortName} (${crate.count} pcs)`
            : `[Klik Kiri] Ambil Kotak ${def.shortName} (${crate.count} pcs)`,
        };
      }
    } else if (data.interactType === 'shelf_slot') {
      const slot = this.findSlot(data.shelfIndex, data.slotIndex);
      if (slot) {
        if (this.heldBox) {
          const heldDef = PRODUCTS[this.heldBox.productId];
          return {
            type: 'shelf_slot',
            shelfIndex: slot.shelfIndex,
            slotIndex: slot.slotIndex,
            prompt: this.isTouchMode
              ? `Taruh ${heldDef.shortName} (Sisa: ${this.heldBox.count})`
              : `[Klik Kiri] Taruh ${heldDef.shortName} ke Rak (Sisa Kotak: ${this.heldBox.count})`,
            secondaryPrompt: slot.productId
              ? this.isTouchMode
                ? 'Ketuk tombol Harga untuk ubah'
                : '[E] Ubah Harga'
              : undefined,
          };
        } else if (slot.productId) {
          const def = PRODUCTS[slot.productId];
          return {
            type: 'shelf_slot',
            shelfIndex: slot.shelfIndex,
            slotIndex: slot.slotIndex,
            productId: slot.productId,
            prompt: `${def.shortName} · ${formatRupiah(this.prices[slot.productId])} (${slot.count}/4)`,
            secondaryPrompt: this.isTouchMode ? 'Ketuk untuk Ubah Harga Jual' : '[E] Ubah Harga Jual',
          };
        } else {
          return {
            type: 'shelf_slot',
            shelfIndex: slot.shelfIndex,
            slotIndex: slot.slotIndex,
            prompt: 'Slot Rak Kosong (Ambil kotak barang untuk mengisi)',
          };
        }
      }
    } else if (data.interactType === 'price_tag') {
      const slot = this.findSlot(data.shelfIndex, data.slotIndex);
      if (slot && slot.productId) {
        const def = PRODUCTS[slot.productId];
        return {
          type: 'price_tag',
          shelfIndex: slot.shelfIndex,
          slotIndex: slot.slotIndex,
          productId: slot.productId,
          prompt: this.isTouchMode
            ? `Ubah Harga ${def.shortName} (${formatRupiah(this.prices[slot.productId])})`
            : `[Klik Kiri / E] Ubah Harga ${def.shortName} (${formatRupiah(this.prices[slot.productId])})`,
        };
      }
    } else if (data.interactType === 'computer') {
      return {
        type: 'computer',
        prompt: this.isTouchMode
          ? 'Buka Komputer Grosir (Pesan Stok)'
          : '[Klik Kiri / E] Buka Komputer Grosir (Pesan Stok)',
      };
    } else if (data.interactType === 'checkout_item') {
      const idx = data.checkoutItemIndex as number;
      const bItem = this.beltItems[idx];
      if (bItem && !bItem.scanned) {
        return {
          type: 'checkout_item',
          checkoutItemIndex: idx,
          prompt: this.isTouchMode
            ? `Pindai ${bItem.name} (${formatRupiah(bItem.price)})`
            : `[Klik Kiri] Pindai ${bItem.name} (${formatRupiah(bItem.price)})`,
        };
      }
    } else if (data.interactType === 'cash_drawer') {
      if (this.activeCustomer && this.activeCustomer.phase === 'paying') {
        return {
          type: 'cash_drawer',
          prompt:
            this.activeCustomer.paymentMethod === 'cash'
              ? this.isTouchMode
                ? `Buka Laci Kasir (Tunai ${formatRupiah(this.activeCustomer.cashGiven)})`
                : `[Klik Kiri / E] Buka Laci Kasir (Tunai ${formatRupiah(this.activeCustomer.cashGiven)})`
              : 'Pelanggan membayar dengan Kartu (Gunakan Mesin EDC)',
        };
      }
      return {
        type: 'cash_drawer',
        prompt: 'Laci Kasir Tunai',
      };
    } else if (data.interactType === 'card_terminal') {
      if (this.activeCustomer && this.activeCustomer.phase === 'paying') {
        return {
          type: 'card_terminal',
          prompt:
            this.activeCustomer.paymentMethod === 'card'
              ? this.isTouchMode
                ? 'Proses Pembayaran Kartu'
                : '[Klik Kiri / E] Proses Pembayaran Kartu'
              : 'Pelanggan membayar Tunai (Klik Laci Kasir)',
        };
      }
      return {
        type: 'card_terminal',
        prompt: 'Mesin EDC Kartu',
      };
    } else if (data.interactType === 'door_sign') {
      if (this.minuteOfDay >= this.closeMinute) {
        return {
          type: 'door_sign',
          prompt: 'Toko Sudah Tutup (20:00) · Layani pelanggan tersisa',
        };
      }
      if (this.isStoreClosing) {
        return {
          type: 'door_sign',
          prompt: this.isTouchMode
            ? 'Balik Papan ke BUKA'
            : '[Klik Kiri / E] Balik Papan ke BUKA',
          secondaryPrompt:
            this.customers.length === 0 && !this.activeCustomer
              ? this.isTouchMode
                ? 'Ketuk Tutup Buku di kanan atas'
                : '[T] Tutup Buku Sekarang'
              : `Menunggu ${this.customers.length} pelanggan keluar`,
        };
      }
      return {
        type: 'door_sign',
        prompt: this.isTouchMode
          ? 'Balik Papan ke TUTUP (Berhenti Terima Pelanggan)'
          : '[Klik Kiri / E] Balik Papan ke TUTUP (Berhenti Terima Pelanggan)',
      };
    }

    return null;
  }

  private updateDayTime(delta: number) {
    if (!this.hasStarted || this.activeModal === 'summary') return;

    // 1 real second = 3.2 in-game minutes (or 3x faster with timeScale = 3)
    if (!this.isStoreClosing) {
      this.minuteOfDay += delta * 3.2 * this.timeScale;
      if (this.minuteOfDay >= this.closeMinute) {
        this.minuteOfDay = this.closeMinute;
        this.isStoreClosing = true;
        this.refreshDoorSign();
        this.saveProgress();
        this.showToast('Jam tutup (20:00)! Layani pelanggan tersisa untuk tutup buku.');
      }
      this.hudDirty = true;
    }

    // Sync analog wall clock hands with in-game time
    if (this.clockHourHand && this.clockMinuteHand) {
      const hours = (this.minuteOfDay / 60) % 12;
      const mins = this.minuteOfDay % 60;
      this.clockHourHand.rotation.z = -(hours / 12) * Math.PI * 2;
      this.clockMinuteHand.rotation.z = -(mins / 60) * Math.PI * 2;
    }

    // Auto-close day when natural closing hour arrives and store is empty
    if (
      this.isStoreClosing &&
      this.minuteOfDay >= this.closeMinute &&
      this.customers.length === 0 &&
      !this.activeCustomer
    ) {
      this.triggerEndOfDaySummary();
    }
  }

  private triggerEndOfDaySummary() {
    this.clearInputs();
    this.activeModal = 'summary';
    this.daySummary = {
      day: this.day,
      revenue: this.dayRevenue,
      expenses: this.dayExpenses,
      netProfit: this.dayRevenue - this.dayExpenses,
      customersServed: this.dayCustomersServed,
      itemsSold: this.dayItemsSold,
      endingBalance: this.balance,
      storeRating: Number(this.storeRating.toFixed(1)),
    };
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.hudDirty = true;
    this.emitHudState();
  }

  private showCustomerReaction(
    cust: CustomerEntity,
    text: string,
    tone: ReactionTone,
    ratingDelta: number
  ) {
    drawReactionBubbleCanvas(cust.parts.reactionCanvas, text, tone);
    cust.parts.reactionTexture.needsUpdate = true;
    cust.parts.reactionSprite.visible = true;
    cust.parts.reactionSprite.position.y = 2.0;
    (cust.parts.reactionSprite.material as THREE.SpriteMaterial).opacity = 1;
    cust.reactionTimer = 2.5;

    if (ratingDelta !== 0) {
      this.storeRating = THREE.MathUtils.clamp(
        Math.round((this.storeRating + ratingDelta) * 100) / 100,
        1.0,
        5.0
      );
      this.hudDirty = true;
    }
  }

  private updateCustomerSpawning(delta: number) {
    if (!this.hasStarted || this.isStoreClosing || this.activeModal === 'summary') return;

    const stockedSlots = this.shelfSlots.filter((s) => s.count > 0 && s.productId !== null);
    const activeNonLeaving = this.customers.filter((c) => c.phase !== 'leaving').length;

    // Rating directly drives maximum concurrent shoppers & spawn rate
    const maxCustomers = this.storeRating >= 4.3 ? 5 : this.storeRating >= 3.2 ? 4 : 3;

    if (stockedSlots.length === 0) {
      // Allow an occasional shopper to walk in and react "Barang habis!" if empty
      if (activeNonLeaving >= 1) return;
      this.customerSpawnTimer -= delta;
      if (this.customerSpawnTimer <= 0) {
        this.spawnCustomer(this.shelfSlots);
        this.customerSpawnTimer = 14;
      }
      return;
    }

    if (activeNonLeaving >= maxCustomers) return;

    this.customerSpawnTimer -= delta;
    if (this.customerSpawnTimer <= 0) {
      this.spawnCustomer(stockedSlots);
      // Higher rating + competitive prices bring customers significantly faster
      const ratingFactor = (5.0 - this.storeRating) * 2.1; // 0s at 5.0*, +8.4s at 1.0*
      this.customerSpawnTimer = Math.max(4.8, 5.5 + ratingFactor + Math.random() * 3.0);
    }
  }

  private spawnCustomer(candidateSlots: ShelfSlotRef[]) {
    const shirt = SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)];
    const hair = HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)];
    const parts = this.modelFactory.createCustomerModel(shirt, hair);
    parts.group.position.copy(this.doorOutsidePos);
    this.scene.add(parts.group);

    const targetSlot = candidateSlots[Math.floor(Math.random() * candidateSlots.length)];
    targetSlot.hitMesh.getWorldPosition(_worldPos);
    const shelfSpot = new THREE.Vector3(_worldPos.x, 0, _worldPos.z + 0.92);

    const name = CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)];
    const desiredCount = 1 + Math.floor(Math.random() * 3); // 1-3 items

    const waypoints: THREE.Vector3[] = [this.doorInsidePos.clone()];
    if (shelfSpot.z < -1.5) {
      waypoints.push(new THREE.Vector3(-0.6, 0, 1.4));
      waypoints.push(new THREE.Vector3(-0.6, 0, -2.0));
    } else {
      waypoints.push(new THREE.Vector3(-0.6, 0, 1.4));
    }
    waypoints.push(shelfSpot);

    const cust: CustomerEntity = {
      id: `cust_${this.nextCustomerId++}`,
      name,
      parts,
      phase: 'browsing',
      waypoints,
      targetShelfSlot: targetSlot,
      desiredCount,
      basket: [],
      waitTimer: 0,
      walkCycle: 0,
      paymentMethod: Math.random() < 0.55 ? 'cash' : 'card',
      cashGiven: 0,
      queueIndex: -1,
      reactionTimer: 0,
    };

    this.customers.push(cust);
    soundFX.playDoorChime();
  }

  private updateCustomers(delta: number) {
    for (let i = this.customers.length - 1; i >= 0; i--) {
      const cust = this.customers[i];

      // Animate floating reaction speech bubble above head
      if (cust.reactionTimer > 0) {
        cust.reactionTimer -= delta;
        cust.parts.reactionSprite.position.y += delta * 0.1;
        if (cust.reactionTimer < 0.6) {
          (cust.parts.reactionSprite.material as THREE.SpriteMaterial).opacity = Math.max(
            0,
            cust.reactionTimer / 0.6
          );
        }
        if (cust.reactionTimer <= 0) {
          cust.parts.reactionSprite.visible = false;
        }
      }

      if (cust.waypoints.length > 0) {
        const target = cust.waypoints[0];
        _toTarget.subVectors(target, cust.parts.group.position);
        _toTarget.y = 0;
        const dist = _toTarget.length();

        if (dist < 0.12) {
          cust.parts.group.position.x = target.x;
          cust.parts.group.position.z = target.z;
          cust.waypoints.shift();
          this.onCustomerWaypointReached(cust);
        } else {
          _toTarget.normalize();
          const speed = 1.85;
          cust.parts.group.position.addScaledVector(_toTarget, Math.min(dist, speed * delta));

          // Smooth facing direction
          const targetAngle = Math.atan2(_toTarget.x, _toTarget.z);
          cust.parts.group.rotation.y = targetAngle;

          // Articulated walk cycle
          cust.walkCycle += delta * 9;
          const swing = Math.sin(cust.walkCycle) * 0.55;
          cust.parts.leftLeg.rotation.x = swing;
          cust.parts.rightLeg.rotation.x = -swing;
          cust.parts.leftArm.rotation.x = -swing * 0.5;
          cust.parts.rightArm.rotation.x = swing * 0.35;
        }
      } else {
        // Idle pose
        cust.parts.leftLeg.rotation.x = THREE.MathUtils.damp(cust.parts.leftLeg.rotation.x, 0, 10, delta);
        cust.parts.rightLeg.rotation.x = THREE.MathUtils.damp(cust.parts.rightLeg.rotation.x, 0, 10, delta);
        cust.parts.leftArm.rotation.x = THREE.MathUtils.damp(cust.parts.leftArm.rotation.x, 0, 10, delta);
        cust.parts.rightArm.rotation.x = THREE.MathUtils.damp(cust.parts.rightArm.rotation.x, 0, 10, delta);

        if (cust.phase === 'picking') {
          cust.waitTimer -= delta;
          if (cust.waitTimer <= 0) {
            this.performCustomerPick(cust);
          }
        } else if (cust.phase === 'leaving') {
          this.scene.remove(cust.parts.group);
          cust.parts.reactionTexture.dispose();
          this.disposeEphemeralObject(cust.parts.group);
          this.customers.splice(i, 1);
          this.hudDirty = true;
        } else if (cust.phase === 'at_register' || cust.phase === 'paying') {
          // Face the checkout counter (+Z)
          cust.parts.group.rotation.y = 0;
          cust.parts.statusMesh.rotation.y += delta * 2.5;
        }
      }
    }
  }

  private onCustomerWaypointReached(cust: CustomerEntity) {
    if (cust.waypoints.length > 0) return;

    if (cust.phase === 'browsing') {
      // Face the shelf (-Z) and pause briefly to inspect price & items
      cust.parts.group.rotation.y = Math.PI;
      cust.phase = 'picking';
      cust.waitTimer = 1.05;
    } else if (cust.phase === 'queuing') {
      if (cust.queueIndex === 0 && !this.activeCustomer) {
        this.beginCheckoutForCustomer(cust);
      }
    }
  }

  private performCustomerPick(cust: CustomerEntity) {
    const slotsToCheck: ShelfSlotRef[] = [];
    if (cust.targetShelfSlot && cust.targetShelfSlot.count > 0) {
      slotsToCheck.push(cust.targetShelfSlot);
    }
    this.shelfSlots.forEach((s) => {
      if (s.count > 0 && s !== cust.targetShelfSlot) slotsToCheck.push(s);
    });

    if (slotsToCheck.length === 0) {
      // All shelves empty!
      this.showCustomerReaction(cust, 'Barang habis!', 'warn', -0.15);
      cust.phase = 'leaving';
      cust.waypoints = [
        new THREE.Vector3(-0.6, 0, 2.0),
        this.doorInsidePos.clone(),
        this.doorOutsidePos.clone(),
      ];
      return;
    }

    let sawOverpriced = false;
    let bestPriceTone: 'cheap' | 'fair' | 'pricey' | null = null;

    for (const slot of slotsToCheck) {
      if (!slot.productId || slot.count <= 0) continue;
      const pid = slot.productId;
      const price = this.prices[pid];
      const base = PRODUCTS[pid].basePrice;
      const ratio = price / base;

      // Too expensive -> refuses item
      if (ratio > 1.45) {
        sawOverpriced = true;
        continue;
      }

      // Slightly pricey -> buys at most 1 item reluctantly
      const limitForSlot = ratio > 1.2 ? 1 : cust.desiredCount;
      if (ratio <= 0.85) {
        bestPriceTone = 'cheap';
      } else if (ratio <= 1.2 && bestPriceTone !== 'cheap') {
        bestPriceTone = 'fair';
      } else if (ratio > 1.2 && !bestPriceTone) {
        bestPriceTone = 'pricey';
      }

      let takenFromSlot = 0;
      while (
        cust.basket.length < cust.desiredCount &&
        takenFromSlot < limitForSlot &&
        slot.count > 0 &&
        slot.productId
      ) {
        const taken = this.removeOneItemFromSlot(slot);
        if (taken) {
          takenFromSlot++;
          cust.basket.push({ productId: taken, price });
          const mini = this.modelFactory.createProductMesh(taken, 0.55);
          mini.position.set((cust.basket.length - 2) * 0.08, 0, 0);
          cust.parts.basketItemsGroup.add(mini);
        }
      }
      if (cust.basket.length >= cust.desiredCount) break;
    }

    if (cust.basket.length === 0) {
      if (sawOverpriced) {
        this.showCustomerReaction(cust, 'Terlalu mahal!', 'bad', -0.18);
      } else {
        this.showCustomerReaction(cust, 'Barang habis!', 'warn', -0.15);
      }
      cust.phase = 'leaving';
      cust.waypoints = [
        new THREE.Vector3(-0.6, 0, 2.0),
        this.doorInsidePos.clone(),
        this.doorOutsidePos.clone(),
      ];
      return;
    }

    // Show immediate price reaction above head
    if (bestPriceTone === 'cheap') {
      this.showCustomerReaction(cust, 'Murah banget!', 'good', 0.1);
    } else if (bestPriceTone === 'pricey') {
      this.showCustomerReaction(cust, 'Agak mahal...', 'warn', -0.05);
    } else if (sawOverpriced) {
      this.showCustomerReaction(cust, 'Sebagian mahal!', 'warn', -0.06);
    } else {
      this.showCustomerReaction(cust, 'Harga pas!', 'good', 0.04);
    }

    // Walk to queue spot
    const queuingCount = this.customers.filter(
      (c) => c.phase === 'queuing' || c.phase === 'at_register' || c.phase === 'paying'
    ).length;
    cust.queueIndex = Math.min(queuingCount, this.queuePositions.length - 1);
    cust.phase = 'queuing';

    const qPos = this.queuePositions[cust.queueIndex];
    const path: THREE.Vector3[] = [];
    if (cust.parts.group.position.z < -1.5) {
      path.push(new THREE.Vector3(-0.6, 0, -2.0));
      path.push(new THREE.Vector3(-0.6, 0, 1.4));
    }
    path.push(new THREE.Vector3(1.5, 0, qPos.z));
    path.push(qPos.clone());
    cust.waypoints = path;
  }

  private advanceCustomerQueue() {
    const queued = this.customers
      .filter((c) => c.phase === 'queuing')
      .sort((a, b) => a.queueIndex - b.queueIndex);

    queued.forEach((cust, idx) => {
      cust.queueIndex = idx;
      cust.waypoints = [this.queuePositions[Math.min(idx, this.queuePositions.length - 1)].clone()];
    });
  }

  private beginCheckoutForCustomer(cust: CustomerEntity) {
    this.activeCustomer = cust;
    cust.phase = 'at_register';
    cust.parts.statusMesh.visible = true;

    const total = cust.basket.reduce((s, b) => s + b.price, 0);
    // Pick realistic Rupiah bill(s) tendered by customer >= total
    const billCandidates = [20000, 50000, 100000, 150000, 200000].filter((v) => v >= total);
    if (billCandidates.length > 0 && Math.random() < 0.85) {
      cust.cashGiven = billCandidates[0];
    } else {
      cust.cashGiven = Math.ceil(total / 10000) * 10000;
    }

    // Place items on conveyor belt!
    this.beltItems = cust.basket.map((item, idx) => {
      const def = PRODUCTS[item.productId];
      const mesh = this.modelFactory.createProductMesh(item.productId, 1.0);
      const spot = this.checkoutRig.itemSpots[idx % this.checkoutRig.itemSpots.length].clone();
      mesh.position.copy(spot);

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.34, 0.28),
        this.modelFactory.getHiddenHitMat()
      );
      hitMesh.position.y = 0.14;
      hitMesh.userData = { interactType: 'checkout_item', checkoutItemIndex: idx };
      mesh.add(hitMesh);

      this.checkoutRig.group.add(mesh);
      this.interactables.push(hitMesh);

      return {
        productId: item.productId,
        name: def.shortName,
        price: item.price,
        scanned: false,
        mesh,
        hitMesh,
        targetPos: spot.clone(),
      };
    });

    // Clear customer basket visual since items are now on the belt
    while (cust.parts.basketItemsGroup.children.length > 0) {
      cust.parts.basketItemsGroup.remove(cust.parts.basketItemsGroup.children[0]);
    }

    this.refreshPosScreen();
    this.hudDirty = true;
  }

  private updateCheckoutVisuals(delta: number) {
    this.beltItems.forEach((item) => {
      item.mesh.position.x = THREE.MathUtils.damp(item.mesh.position.x, item.targetPos.x, 10, delta);
      item.mesh.position.z = THREE.MathUtils.damp(item.mesh.position.z, item.targetPos.z, 10, delta);
    });

    if (this.cashDrawerBounce > 0) {
      this.cashDrawerBounce = Math.max(0, this.cashDrawerBounce - delta * 4);
      this.checkoutRig.cashDrawerMesh.position.z = -0.05 + Math.sin(this.cashDrawerBounce * Math.PI) * 0.18;
    }

    // Subtle conveyor scroll when items are being scanned
    if (this.beltItems.some((i) => !i.scanned)) {
      this.checkoutRig.conveyorTexture.offset.y -= delta * 0.15;
    }
  }

  private getCheckoutState(): CheckoutDisplayState {
    if (!this.activeCustomer) {
      return {
        active: false,
        customerName: '',
        items: [],
        scannedTotal: 0,
        totalAmount: 0,
        allScanned: false,
        paymentMethod: 'cash',
        cashGiven: 0,
      };
    }

    const items = this.beltItems.map((i) => ({
      productId: i.productId,
      name: i.name,
      price: i.price,
      scanned: i.scanned,
    }));
    const scannedTotal = items.filter((i) => i.scanned).reduce((acc, i) => acc + i.price, 0);
    const totalAmount = items.reduce((acc, i) => acc + i.price, 0);
    const allScanned = items.length > 0 && items.every((i) => i.scanned);

    return {
      active: true,
      customerName: this.activeCustomer.name,
      items,
      scannedTotal,
      totalAmount,
      allScanned,
      paymentMethod: this.activeCustomer.paymentMethod,
      cashGiven: this.activeCustomer.cashGiven,
    };
  }

  private refreshPosScreen() {
    drawPosScreenCanvas(this.checkoutRig.posCanvas, this.getCheckoutState());
    this.checkoutRig.posTexture.needsUpdate = true;
  }

  private emitHudState() {
    const shelfStockCounts: Record<ProductId, number> = {
      milk: 0,
      bread: 0,
      coffee: 0,
      juice: 0,
      cereal: 0,
    };
    this.shelfSlots.forEach((s) => {
      if (s.productId) {
        shelfStockCounts[s.productId] += s.count;
      }
    });

    const warehouseBoxCounts: Record<ProductId, number> = {
      milk: 0,
      bread: 0,
      coffee: 0,
      juice: 0,
      cereal: 0,
    };
    this.crates.forEach((c) => {
      warehouseBoxCounts[c.productId] += 1;
    });

    this.onHudUpdate({
      balance: this.balance,
      day: this.day,
      minuteOfDay: this.minuteOfDay,
      isStoreClosing: this.isStoreClosing,
      isPointerLocked: this.isPointerLocked,
      hasStarted: this.hasStarted,
      activeModal: this.activeModal,
      heldBox: this.heldBox ? { ...this.heldBox } : null,
      hoverTarget: this.currentHover ? { ...this.currentHover } : null,
      checkout: this.getCheckoutState(),
      prices: { ...this.prices },
      shelfStockCounts,
      warehouseBoxCounts,
      toastMessage: this.toastMessage,
      daySummary: this.daySummary,
      editingPriceProduct: this.editingPriceProduct,
      dayRevenue: this.dayRevenue,
      dayExpenses: this.dayExpenses,
      storeRating: Number(this.storeRating.toFixed(1)),
      hasSavedProgress: this.hasSavedProgress,
      timeScale: this.timeScale,
      activeCustomersCount: this.customers.length,
      isTouchMode: this.isTouchMode,
      webglError: this.webglError,
    });
    this.hudDirty = false;
  }

  private afterDraw(cb: () => void) {
    if (this.disposed || this.contextLost) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || gl.isContextLost()) return;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.contextLost) {
        if (sync) {
          try {
            gl.deleteSync(sync);
          } catch {
            // ignore
          }
        }
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick() {
    if (this.disposed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private updateAdaptiveResolution(delta: number) {
    if (!this.isTouchMode || this.isSoftwareGl || !this.hasStarted || this.activeModal !== 'none') {
      return;
    }
    if (this.perfCooldown > 0) {
      this.perfCooldown -= delta;
      return;
    }

    this.perfSampleFrames += 1;
    this.perfSampleTime += delta;
    if (this.perfSampleTime < 1.5) return;

    const avgMs = (this.perfSampleTime / this.perfSampleFrames) * 1000;
    this.perfSampleFrames = 0;
    this.perfSampleTime = 0;

    const nativeCap = Math.min(window.devicePixelRatio || 1, 1.5);
    let nextDpr = this.currentMaxDpr;

    if (avgMs > 24 && this.currentMaxDpr > 1.05) {
      nextDpr = Math.max(1.0, Math.round((this.currentMaxDpr - 0.2) * 100) / 100);
    } else if (avgMs < 13 && this.currentMaxDpr < nativeCap - 0.05) {
      nextDpr = Math.min(nativeCap, Math.round((this.currentMaxDpr + 0.1) * 100) / 100);
    }

    if (Math.abs(nextDpr - this.currentMaxDpr) > 0.02) {
      this.currentMaxDpr = nextDpr;
      this.renderer.setPixelRatio(this.currentMaxDpr);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
      this.perfCooldown = 4.0;
    }
  }

  private tick() {
    if (this.disposed || this.contextLost || !this.initialized) return;

    const now = performance.now();
    const delta = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const isSimulationPaused =
      this.activeModal === 'paused' || this.activeModal === 'summary';

    this.updatePlayerMovement(delta);
    this.updateRaycaster(delta);
    if (!isSimulationPaused) {
      this.updateDayTime(delta);
      this.updateCustomerSpawning(delta);
      this.updateCustomers(delta);
      this.updateCheckoutVisuals(delta);
      this.updateAdaptiveResolution(delta);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= delta;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.hudDirty = true;
      }
    }

    if (this.hasStarted && this.activeModal === 'none') {
      this.autoSaveAccumulator += delta;
      if (this.autoSaveAccumulator >= 5.0) {
        this.autoSaveAccumulator = 0;
        this.saveProgress();
      }
    }

    this.hudSyncAccumulator += delta;
    if (this.hudDirty || this.hudSyncAccumulator >= 0.25) {
      this.hudSyncAccumulator = 0;
      this.emitHudState();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private disposeMaterialAndTextures(mat: THREE.Material) {
    if (mat.userData.shared) return;
    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial) {
      mat.map?.dispose();
      if ('emissiveMap' in mat) mat.emissiveMap?.dispose();
      if ('roughnessMap' in mat) mat.roughnessMap?.dispose();
      if ('metalnessMap' in mat) mat.metalnessMap?.dispose();
      if ('normalMap' in mat) mat.normalMap?.dispose();
      mat.alphaMap?.dispose();
    }
    mat.dispose();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    if (!this.initialized) return;

    if (this.hasStarted) {
      this.saveProgress();
    }

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    window.removeEventListener('beforeunload', this.handleBeforeUnloadBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityChangeBound);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDownBound);
    this.renderer.domElement.removeEventListener('touchstart', this.handleTouchStartBound);
    this.renderer.domElement.removeEventListener('touchmove', this.handleTouchMoveBound);
    this.renderer.domElement.removeEventListener('touchend', this.handleTouchEndBound);
    this.renderer.domElement.removeEventListener('touchcancel', this.handleTouchEndBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenuBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    document.removeEventListener('pointerlockerror', this.handlePointerLockErrorBound);

    this.scene.environment?.dispose();
    this.scene.environment = null;

    this.doorSignTexture?.dispose();
    this.checkoutRig?.posTexture?.dispose();
    this.checkoutRig?.conveyorTexture?.dispose();
    this.shelfSlots.forEach((slot) => slot.priceTexture?.dispose());

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
      if (obj instanceof THREE.Mesh) {
        if (!obj.geometry.userData.shared) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => this.disposeMaterialAndTextures(m));
        } else {
          this.disposeMaterialAndTextures(obj.material);
        }
      } else if (obj instanceof THREE.Sprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });

    this.modelFactory.dispose();
    this.renderer.renderLists?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
