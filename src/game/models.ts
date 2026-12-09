import * as THREE from 'three';
import { PRODUCTS, ProductId } from '../types/game';
import {
  createAwningTexture,
  createCardboardTexture,
  createClockFaceTexture,
  createComputerScreenTexture,
  createContactShadowTexture,
  createConveyorTexture,
  createProductLabelTexture,
  createQrisStandTexture,
  createSignTexture,
  createWoodGrainTexture,
  drawPosScreenCanvas,
  drawPriceTagCanvas,
} from './textures';

export interface ShelfSlotRef {
  shelfIndex: number;
  slotIndex: number;
  productId: ProductId | null;
  count: number;
  maxCount: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  priceTagMesh: THREE.Mesh;
  priceCanvas: HTMLCanvasElement;
  priceTexture: THREE.CanvasTexture;
  itemAnchors: THREE.Vector3[];
  itemMeshes: THREE.Group[];
}

export interface CheckoutRig {
  group: THREE.Group;
  posCanvas: HTMLCanvasElement;
  posTexture: THREE.CanvasTexture;
  cashDrawerMesh: THREE.Mesh;
  cardTerminalMesh: THREE.Mesh;
  conveyorTexture: THREE.CanvasTexture;
  beltStartLocal: THREE.Vector3;
  beltEndLocal: THREE.Vector3;
  itemSpots: THREE.Vector3[];
}

export interface CustomerMeshParts {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  basketGroup: THREE.Group;
  basketItemsGroup: THREE.Group;
  statusMesh: THREE.Mesh;
  reactionSprite: THREE.Sprite;
  reactionCanvas: HTMLCanvasElement;
  reactionTexture: THREE.CanvasTexture;
}

export class ModelFactory {
  private anisotropy: number;
  private productLabelTex: Partial<Record<ProductId, THREE.CanvasTexture>> = {};
  private cardboardTex: Partial<Record<ProductId, THREE.CanvasTexture>> = {};
  private shadowTex: THREE.CanvasTexture;
  private sharedGeos = new Map<string, THREE.BufferGeometry>();
  private sharedMats = new Map<string, THREE.Material>();

  constructor(anisotropy: number) {
    this.anisotropy = anisotropy;
    this.shadowTex = createContactShadowTexture();
  }

  private getGeo<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
    let geo = this.sharedGeos.get(key) as T | undefined;
    if (!geo) {
      geo = create();
      geo.userData.shared = true;
      this.sharedGeos.set(key, geo);
    }
    return geo;
  }

  private getMat<T extends THREE.Material>(key: string, create: () => T): T {
    let mat = this.sharedMats.get(key) as T | undefined;
    if (!mat) {
      mat = create();
      mat.userData.shared = true;
      this.sharedMats.set(key, mat);
    }
    return mat;
  }

  public getHiddenHitMat(): THREE.MeshBasicMaterial {
    return this.getMat('hiddenHit', () => new THREE.MeshBasicMaterial({ visible: false }));
  }

  public dispose() {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedGeos.clear();
    this.sharedMats.forEach((m) => {
      if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
        if (m.map && m.map !== this.shadowTex) m.map.dispose();
        if ('emissiveMap' in m && m.emissiveMap) m.emissiveMap.dispose();
      }
      m.dispose();
    });
    this.sharedMats.clear();
    Object.values(this.productLabelTex).forEach((t) => t?.dispose());
    Object.values(this.cardboardTex).forEach((t) => t?.dispose());
    this.shadowTex.dispose();
  }

  private getProductLabelTex(productId: ProductId): THREE.CanvasTexture {
    if (!this.productLabelTex[productId]) {
      this.productLabelTex[productId] = createProductLabelTexture(
        PRODUCTS[productId],
        this.anisotropy
      );
    }
    return this.productLabelTex[productId]!;
  }

  private getCardboardTex(productId: ProductId): THREE.CanvasTexture {
    if (!this.cardboardTex[productId]) {
      this.cardboardTex[productId] = createCardboardTexture(
        this.anisotropy,
        PRODUCTS[productId]
      );
    }
    return this.cardboardTex[productId]!;
  }

  public createContactShadow(width: number, depth: number, opacity = 0.4): THREE.Mesh {
    const geo = this.getGeo(`shadow:${width.toFixed(2)}:${depth.toFixed(2)}`, () => {
      const g = new THREE.PlaneGeometry(width, depth);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const mat = this.getMat(`shadowMat:${opacity.toFixed(2)}`, () =>
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.008;
    return mesh;
  }

  // Multi-part procedural 3D product models (bottom-center pivot at y=0, shared geos/mats)
  public createProductMesh(productId: ProductId, scale = 1): THREE.Group {
    const group = new THREE.Group();
    const def = PRODUCTS[productId];
    const labelTex = this.getProductLabelTex(productId);

    if (productId === 'milk') {
      const bodyMat = this.getMat('milkBody', () =>
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.05 })
      );
      const body = new THREE.Mesh(
        this.getGeo('milkBodyGeo', () => new THREE.BoxGeometry(0.13, 0.22, 0.13)),
        bodyMat
      );
      body.position.y = 0.11;
      group.add(body);

      const labelMat = this.getMat(`label:${productId}`, () =>
        new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.35 })
      );
      const label = new THREE.Mesh(
        this.getGeo('milkLabelGeo', () => new THREE.PlaneGeometry(0.115, 0.18)),
        labelMat
      );
      label.position.set(0, 0.11, 0.066);
      group.add(label);

      const topMat = this.getMat(`top:${productId}`, () =>
        new THREE.MeshStandardMaterial({ color: def.primaryColor, roughness: 0.5 })
      );
      const gable = new THREE.Mesh(
        this.getGeo('milkGableGeo', () => new THREE.ConeGeometry(0.09, 0.06, 4)),
        topMat
      );
      gable.rotation.y = Math.PI / 4;
      gable.position.y = 0.25;
      group.add(gable);

      const capMat = this.getMat('whiteCap', () =>
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28 })
      );
      const cap = new THREE.Mesh(
        this.getGeo('milkCapGeo', () => new THREE.CylinderGeometry(0.02, 0.02, 0.025, 10)),
        capMat
      );
      cap.position.set(0.02, 0.255, 0.025);
      group.add(cap);
    } else if (productId === 'bread') {
      const crustMat = this.getMat('breadCrust', () =>
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 })
      );
      const loaf = new THREE.Mesh(
        this.getGeo('breadLoafGeo', () => new THREE.BoxGeometry(0.22, 0.13, 0.13)),
        crustMat
      );
      loaf.position.y = 0.065;
      group.add(loaf);

      const crownMat = this.getMat('breadCrown', () =>
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 })
      );
      const topCrown = new THREE.Mesh(
        this.getGeo('breadCrownGeo', () => new THREE.CylinderGeometry(0.065, 0.065, 0.215, 10)),
        crownMat
      );
      topCrown.rotation.z = Math.PI / 2;
      topCrown.position.y = 0.125;
      group.add(topCrown);

      const wrapperBand = new THREE.Mesh(
        this.getGeo('breadBandGeo', () => new THREE.BoxGeometry(0.11, 0.145, 0.138)),
        this.getMat(`label:${productId}`, () =>
          new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.3 })
        )
      );
      wrapperBand.position.y = 0.08;
      group.add(wrapperBand);
    } else if (productId === 'coffee') {
      const tinMat = this.getMat(`coffeeTin:${productId}`, () =>
        new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.45, metalness: 0.15 })
      );
      const cylinder = new THREE.Mesh(
        this.getGeo('coffeeCylGeo', () => new THREE.CylinderGeometry(0.068, 0.068, 0.21, 14)),
        tinMat
      );
      cylinder.position.y = 0.105;
      group.add(cylinder);

      const rimMat = this.getMat('coffeeRim', () =>
        new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.25, metalness: 0.8 })
      );
      const lid = new THREE.Mesh(
        this.getGeo('coffeeLidGeo', () => new THREE.CylinderGeometry(0.072, 0.072, 0.03, 14)),
        rimMat
      );
      lid.position.y = 0.22;
      group.add(lid);

      const baseRing = new THREE.Mesh(
        this.getGeo('coffeeBaseGeo', () => new THREE.CylinderGeometry(0.07, 0.07, 0.015, 14)),
        rimMat
      );
      baseRing.position.y = 0.008;
      group.add(baseRing);
    } else if (productId === 'juice') {
      const juiceMat = this.getMat('juiceBody', () =>
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.25, metalness: 0.05 })
      );
      const body = new THREE.Mesh(
        this.getGeo('juiceBodyGeo', () => new THREE.CylinderGeometry(0.058, 0.06, 0.16, 12)),
        juiceMat
      );
      body.position.y = 0.08;
      group.add(body);

      const neck = new THREE.Mesh(
        this.getGeo('juiceNeckGeo', () => new THREE.CylinderGeometry(0.025, 0.058, 0.06, 12)),
        juiceMat
      );
      neck.position.y = 0.19;
      group.add(neck);

      const labelBand = new THREE.Mesh(
        this.getGeo('juiceLabelGeo', () => new THREE.CylinderGeometry(0.061, 0.061, 0.09, 12)),
        this.getMat(`label:${productId}`, () =>
          new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.35 })
        )
      );
      labelBand.position.y = 0.085;
      group.add(labelBand);

      const capMat = this.getMat('whiteCap', () =>
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28 })
      );
      const cap = new THREE.Mesh(
        this.getGeo('juiceCapGeo', () => new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10)),
        capMat
      );
      cap.position.y = 0.232;
      group.add(cap);
    } else {
      const boxMat = this.getMat(`cerealBox:${productId}`, () =>
        new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.65 })
      );
      const box = new THREE.Mesh(
        this.getGeo('cerealBoxGeo', () => new THREE.BoxGeometry(0.17, 0.26, 0.085)),
        boxMat
      );
      box.position.y = 0.13;
      group.add(box);

      const faceGeo = this.getGeo('cerealFaceGeo', () => new THREE.PlaneGeometry(0.155, 0.24));
      const faceMat = this.getMat(`label:${productId}`, () =>
        new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.4 })
      );
      const front = new THREE.Mesh(faceGeo, faceMat);
      front.position.set(0, 0.13, 0.044);
      group.add(front);

      const back = new THREE.Mesh(faceGeo, faceMat);
      back.rotation.y = Math.PI;
      back.position.z = -0.044;
      back.position.y = 0.13;
      group.add(back);

      const topStrip = new THREE.Mesh(
        this.getGeo('cerealStripGeo', () => new THREE.BoxGeometry(0.172, 0.015, 0.087)),
        this.getMat(`top:${productId}`, () =>
          new THREE.MeshStandardMaterial({ color: def.primaryColor, roughness: 0.5 })
        )
      );
      topStrip.position.y = 0.26;
      group.add(topStrip);
    }

    group.scale.setScalar(scale);
    return group;
  }

  // Cardboard box holding wholesale stock (multi-part with open flaps & mini items)
  public createCrateMesh(productId: ProductId, count: number): THREE.Group {
    const group = new THREE.Group();
    const tex = this.getCardboardTex(productId);

    const cardboardMat = this.getMat(`cardboard:${productId}`, () =>
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 })
    );
    const innerMat = this.getMat('cardboardInner', () =>
      new THREE.MeshStandardMaterial({ color: 0xa1764a, roughness: 0.9 })
    );

    const bottom = new THREE.Mesh(
      this.getGeo('crateBottom', () => new THREE.BoxGeometry(0.56, 0.03, 0.44)),
      innerMat
    );
    bottom.position.y = 0.015;
    bottom.receiveShadow = true;
    group.add(bottom);

    const fbGeo = this.getGeo('crateFB', () => new THREE.BoxGeometry(0.56, 0.34, 0.03));
    const frontWall = new THREE.Mesh(fbGeo, cardboardMat);
    frontWall.position.set(0, 0.17, 0.205);
    frontWall.castShadow = true;
    group.add(frontWall);

    const backWall = new THREE.Mesh(fbGeo, cardboardMat);
    backWall.position.set(0, 0.17, -0.205);
    group.add(backWall);

    const lrGeo = this.getGeo('crateLR', () => new THREE.BoxGeometry(0.03, 0.34, 0.38));
    const leftWall = new THREE.Mesh(lrGeo, cardboardMat);
    leftWall.position.set(-0.265, 0.17, 0);
    group.add(leftWall);

    const rightWall = new THREE.Mesh(lrGeo, cardboardMat);
    rightWall.position.set(0.265, 0.17, 0);
    group.add(rightWall);

    const flapGeo = this.getGeo('crateFlap', () => new THREE.BoxGeometry(0.54, 0.02, 0.14));
    const flap1 = new THREE.Mesh(flapGeo, innerMat);
    flap1.position.set(0, 0.35, 0.26);
    flap1.rotation.x = 0.55;
    group.add(flap1);

    const flap2 = new THREE.Mesh(flapGeo, innerMat);
    flap2.position.set(0, 0.35, -0.26);
    flap2.rotation.x = -0.55;
    group.add(flap2);

    const itemsGroup = new THREE.Group();
    itemsGroup.name = 'crateItems';
    const maxDisplay = Math.min(count, 6);
    for (let i = 0; i < maxDisplay; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const prod = this.createProductMesh(productId, 0.8);
      prod.position.set((col - 1) * 0.15, 0.03, (row - 0.5) * 0.15);
      itemsGroup.add(prod);
    }
    group.add(itemsGroup);

    group.add(this.createContactShadow(0.68, 0.56, 0.32));
    return group;
  }

  // 3-tier retail shelf gondola with 6 interactive slots (3 cols x 2 accessible tiers)
  public createShelfUnit(shelfIndex: number): {
    group: THREE.Group;
    slots: ShelfSlotRef[];
  } {
    const group = new THREE.Group();
    const width = 3.2;
    const depth = 0.72;
    const height = 2.05;

    const frameMat = this.getMat('shelfFrame', () =>
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.4,
        metalness: 0.65,
      })
    );
    const boardMat = this.getMat('shelfBoard', () =>
      new THREE.MeshStandardMaterial({
        color: 0xe6ded2,
        roughness: 0.6,
        metalness: 0.08,
      })
    );
    const backMat = this.getMat('shelfBack', () =>
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.72,
      })
    );
    const accentTrimMat = this.getMat('shelfAccent', () =>
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        roughness: 0.45,
        metalness: 0.15,
      })
    );

    // Side upright posts (4 posts)
    const postGeo = this.getGeo('shelfPostGeo', () => new THREE.BoxGeometry(0.08, height, 0.08));
    [
      [-width / 2 + 0.04, -depth / 2 + 0.04],
      [width / 2 - 0.04, -depth / 2 + 0.04],
      [-width / 2 + 0.04, depth / 2 - 0.04],
      [width / 2 - 0.04, depth / 2 - 0.04],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, frameMat);
      post.position.set(px, height / 2, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
    });

    // Back panel
    const backPanel = new THREE.Mesh(
      this.getGeo('shelfBackGeo', () => new THREE.BoxGeometry(width - 0.06, height - 0.1, 0.04)),
      backMat
    );
    backPanel.position.set(0, height / 2, -depth / 2 + 0.04);
    backPanel.castShadow = true;
    backPanel.receiveShadow = true;
    group.add(backPanel);

    // Base plinth + top header canopy
    const basePlinth = new THREE.Mesh(
      this.getGeo('shelfPlinthGeo', () => new THREE.BoxGeometry(width, 0.18, depth)),
      frameMat
    );
    basePlinth.position.set(0, 0.09, 0);
    basePlinth.receiveShadow = true;
    group.add(basePlinth);

    const canopy = new THREE.Mesh(
      this.getGeo('shelfCanopyGeo', () => new THREE.BoxGeometry(width + 0.04, 0.14, depth + 0.02)),
      accentTrimMat
    );
    canopy.position.set(0, height - 0.05, 0);
    canopy.castShadow = true;
    group.add(canopy);

    // 3 shelf boards: bottom (y=0.22), mid (y=0.78), upper (y=1.36)
    const boardGeo = this.getGeo('shelfBoardGeo', () => new THREE.BoxGeometry(width - 0.06, 0.05, depth - 0.04));
    const railGeo = this.getGeo('shelfRailGeo', () => new THREE.BoxGeometry(width - 0.06, 0.055, 0.02));
    const boardHeights = [0.22, 0.78, 1.36];
    boardHeights.forEach((by) => {
      const board = new THREE.Mesh(boardGeo, boardMat);
      board.position.set(0, by, 0.01);
      board.castShadow = true;
      board.receiveShadow = true;
      group.add(board);

      // Front rail lip
      const rail = new THREE.Mesh(railGeo, frameMat);
      rail.position.set(0, by + 0.005, depth / 2 - 0.015);
      group.add(rail);
    });

    // Create 6 interactive slots (2 tiers x 3 columns) on heights 0.78 and 1.36
    const interactiveTierYs = [0.78, 1.36];
    const colXs = [-0.98, 0, 0.98];
    const slots: ShelfSlotRef[] = [];

    interactiveTierYs.forEach((tierY, tierIdx) => {
      colXs.forEach((colX, colIdx) => {
        const slotIndex = tierIdx * 3 + colIdx;
        const slotGroup = new THREE.Group();
        slotGroup.position.set(colX, tierY + 0.025, 0.04);
        group.add(slotGroup);

        // Invisible hit box for easy raycasting (shared geo & mat)
        const hitMesh = new THREE.Mesh(
          this.getGeo('slotHitGeo', () => new THREE.BoxGeometry(0.92, 0.48, 0.62)),
          this.getHiddenHitMat()
        );
        hitMesh.position.set(0, 0.24, 0.04);
        hitMesh.userData = {
          interactType: 'shelf_slot',
          shelfIndex,
          slotIndex,
        };
        slotGroup.add(hitMesh);

        // Price tag canvas on front rail
        const priceCanvas = document.createElement('canvas');
        priceCanvas.width = 256;
        priceCanvas.height = 128;
        drawPriceTagCanvas(priceCanvas, null, 0, 0);

        const priceTexture = new THREE.CanvasTexture(priceCanvas);
        priceTexture.colorSpace = THREE.SRGBColorSpace;
        priceTexture.anisotropy = this.anisotropy;

        const priceTagMesh = new THREE.Mesh(
          this.getGeo('priceTagGeo', () => new THREE.PlaneGeometry(0.38, 0.14)),
          new THREE.MeshStandardMaterial({
            map: priceTexture,
            roughness: 0.4,
          })
        );
        priceTagMesh.position.set(0, -0.02, depth / 2 - 0.032);
        priceTagMesh.userData = {
          interactType: 'price_tag',
          shelfIndex,
          slotIndex,
        };
        slotGroup.add(priceTagMesh);

        // 4 item placement anchors (2x2 grid per slot)
        const itemAnchors = [
          new THREE.Vector3(-0.2, 0, 0.12),
          new THREE.Vector3(0.2, 0, 0.12),
          new THREE.Vector3(-0.2, 0, -0.14),
          new THREE.Vector3(0.2, 0, -0.14),
        ];

        slots.push({
          shelfIndex,
          slotIndex,
          productId: null,
          count: 0,
          maxCount: 4,
          group: slotGroup,
          hitMesh,
          priceTagMesh,
          priceCanvas,
          priceTexture,
          itemAnchors,
          itemMeshes: [],
        });
      });
    });

    // Bottom shelf decorative storage crates with handles & front label plates
    const decoColors = [0x475569, 0x15803d, 0x475569];
    const handleMat = this.getMat('shelfHandle', () =>
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.7 })
    );
    const binGeo = this.getGeo('shelfBinGeo', () => new THREE.BoxGeometry(0.84, 0.26, 0.52));
    const handleGeo = this.getGeo('shelfHandleGeo', () => new THREE.BoxGeometry(0.24, 0.04, 0.03));
    colXs.forEach((colX, idx) => {
      const binMat = this.getMat(`shelfBin:${decoColors[idx]}`, () =>
        new THREE.MeshStandardMaterial({ color: decoColors[idx], roughness: 0.65 })
      );
      const bin = new THREE.Mesh(binGeo, binMat);
      bin.position.set(colX, 0.375, 0.02);
      bin.castShadow = true;
      bin.receiveShadow = true;
      group.add(bin);

      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.set(colX, 0.42, 0.285);
      group.add(handle);
    });

    // Side end-cap trim panels for polished retail look
    const endCapMat = this.getMat('shelfEndCap', () =>
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 })
    );
    const endCapGeo = this.getGeo('shelfEndCapGeo', () => new THREE.BoxGeometry(0.03, height - 0.16, depth - 0.08));
    [-width / 2 - 0.015, width / 2 + 0.015].forEach((ex) => {
      const cap = new THREE.Mesh(endCapGeo, endCapMat);
      cap.position.set(ex, height / 2, 0);
      group.add(cap);
    });

    group.add(this.createContactShadow(width + 0.3, depth + 0.3, 0.28));
    return { group, slots };
  }

  public createCheckoutCounter(): CheckoutRig {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a2f,
      roughness: 0.55,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.42,
      metalness: 0.15,
    });
    const counterTopMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.4,
      metalness: 0.25,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.75,
    });

    // Main counter cabinet (2.6m long x 0.9m deep x 0.88m tall)
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.86, 0.92), bodyMat);
    base.position.set(0, 0.43, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Green accent stripe along front
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.14, 0.94), trimMat);
    stripe.position.set(0, 0.76, 0);
    group.add(stripe);

    // Stainless countertop
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.05, 0.98), counterTopMat);
    top.position.set(0, 0.885, 0);
    top.receiveShadow = true;
    group.add(top);

    // Conveyor belt strip (left side where customer puts items)
    const conveyorTexture = createConveyorTexture(this.anisotropy);
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.025, 0.56),
      new THREE.MeshStandardMaterial({
        map: conveyorTexture,
        roughness: 0.75,
      })
    );
    belt.position.set(-0.52, 0.92, 0);
    belt.receiveShadow = true;
    group.add(belt);

    // Scanner glass plate with subtle laser line
    const scanner = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.02, 0.32),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.15,
        metalness: 0.6,
        emissive: 0xef4444,
        emissiveIntensity: 0.25,
      })
    );
    scanner.position.set(0.32, 0.918, 0.04);
    group.add(scanner);

    // POS Monitor stand & screen (facing player on +Z or -Z; counter faces customer at -X/Z)
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 10), darkMetalMat);
    stand.position.set(0.68, 1.04, 0.24);
    group.add(stand);

    const monitorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.05), darkMetalMat);
    monitorHousing.position.set(0.68, 1.24, 0.24);
    monitorHousing.rotation.y = -0.25;
    monitorHousing.castShadow = true;
    group.add(monitorHousing);

    const posCanvas = document.createElement('canvas');
    posCanvas.width = 512;
    posCanvas.height = 320;
    drawPosScreenCanvas(posCanvas, {
      active: false,
      customerName: '',
      items: [],
      scannedTotal: 0,
      totalAmount: 0,
      allScanned: false,
      paymentMethod: 'cash',
      cashGiven: 0,
    });
    const posTexture = new THREE.CanvasTexture(posCanvas);
    posTexture.colorSpace = THREE.SRGBColorSpace;
    posTexture.anisotropy = this.anisotropy;

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.49, 0.31),
      new THREE.MeshStandardMaterial({
        map: posTexture,
        emissive: 0xffffff,
        emissiveMap: posTexture,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      })
    );
    screenMesh.position.set(0.673, 1.24, 0.268);
    screenMesh.rotation.y = -0.25;
    group.add(screenMesh);

    // Cash Drawer (interactive!)
    const cashDrawerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.11, 0.38),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.35,
        metalness: 0.65,
      })
    );
    cashDrawerMesh.position.set(0.68, 0.96, -0.05);
    cashDrawerMesh.castShadow = true;
    cashDrawerMesh.userData = { interactType: 'cash_drawer' };
    group.add(cashDrawerMesh);

    // Green cash icon plate on drawer
    const drawerFace = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.06, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 })
    );
    drawerFace.position.set(0, 0, 0.192);
    cashDrawerMesh.add(drawerFace);

    // EDC Card Terminal (interactive!)
    const cardTerminalMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    cardTerminalMesh.position.set(1.08, 0.97, -0.14);
    cardTerminalMesh.rotation.x = 0.3;
    cardTerminalMesh.castShadow = true;
    cardTerminalMesh.userData = { interactType: 'card_terminal' };
    group.add(cardTerminalMesh);

    const edcScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.6,
      })
    );
    edcScreen.rotation.x = -Math.PI / 2;
    edcScreen.position.set(0, 0.062, -0.03);
    cardTerminalMesh.add(edcScreen);

    // QRIS acrylic tabletop stand on customer edge of counter
    const qrisTex = createQrisStandTexture(this.anisotropy);
    const qrisGroup = new THREE.Group();
    qrisGroup.position.set(-0.08, 0.91, -0.32);
    qrisGroup.rotation.y = Math.PI;
    const qrisBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.02, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.5 })
    );
    qrisBase.position.y = 0.01;
    qrisGroup.add(qrisBase);
    const qrisCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.18, 0.014),
      new THREE.MeshStandardMaterial({ map: qrisTex, roughness: 0.3 })
    );
    qrisCard.position.y = 0.105;
    qrisCard.rotation.x = -0.15;
    qrisGroup.add(qrisCard);
    group.add(qrisGroup);

    // Bagging rack & green shopping bags on counter end
    const bagRack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.22), darkMetalMat);
    bagRack.position.set(1.16, 1.04, 0.2);
    group.add(bagRack);
    const bagFill = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 })
    );
    bagFill.position.set(1.16, 1.05, 0.2);
    group.add(bagFill);

    // Overhead Kasir sign
    const signTex = createSignTexture('KASIR 1', 'Pindai & Pembayaran', '#15803d', '#ffffff', this.anisotropy);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 8), darkMetalMat);
    pole.position.set(-1.18, 1.55, -0.35);
    group.add(pole);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    signBoard.position.set(-1.18, 2.25, -0.35);
    group.add(signBoard);

    group.add(this.createContactShadow(3.0, 1.2, 0.3));

    const itemSpots = [
      new THREE.Vector3(-0.98, 0.935, -0.06),
      new THREE.Vector3(-0.52, 0.935, 0.05),
      new THREE.Vector3(-0.08, 0.935, -0.05),
    ];

    return {
      group,
      posCanvas,
      posTexture,
      cashDrawerMesh,
      cardTerminalMesh,
      conveyorTexture,
      beltStartLocal: new THREE.Vector3(-1.0, 0.935, 0),
      beltEndLocal: new THREE.Vector3(0.25, 0.935, 0),
      itemSpots,
    };
  }

  public createComputerDesk(): { group: THREE.Group; monitorMesh: THREE.Mesh } {
    const group = new THREE.Group();

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xd9b99b,
      roughness: 0.65,
    });
    const legMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.7,
    });

    // Desk top
    const desktop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.8), woodMat);
    desktop.position.y = 0.76;
    desktop.castShadow = true;
    desktop.receiveShadow = true;
    group.add(desktop);

    // 4 legs
    const legGeo = new THREE.BoxGeometry(0.06, 0.74, 0.06);
    [
      [-0.68, -0.33],
      [0.68, -0.33],
      [-0.68, 0.33],
      [0.68, 0.33],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, 0.37, lz);
      leg.castShadow = true;
      group.add(leg);
    });

    // PC Tower
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.44, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.5 })
    );
    tower.position.set(0.55, 1.01, -0.05);
    tower.castShadow = true;
    group.add(tower);

    // Monitor stand + bezel
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.14), legMat);
    stand.position.set(-0.08, 0.88, -0.12);
    group.add(stand);

    const monitorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.05), legMat);
    monitorMesh.position.set(-0.08, 1.15, -0.12);
    monitorMesh.castShadow = true;
    monitorMesh.userData = { interactType: 'computer' };
    group.add(monitorMesh);

    const screenTex = createComputerScreenTexture(this.anisotropy);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.42),
      new THREE.MeshStandardMaterial({
        map: screenTex,
        emissive: 0xffffff,
        emissiveMap: screenTex,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    screen.position.set(0, 0, 0.027);
    screen.userData = { interactType: 'computer' };
    monitorMesh.add(screen);

    // Keyboard & Mouse
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), legMat);
    keyboard.position.set(-0.08, 0.8, 0.14);
    keyboard.userData = { interactType: 'computer' };
    group.add(keyboard);

    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.11), legMat);
    mouse.position.set(0.24, 0.8, 0.14);
    group.add(mouse);

    // Sign above computer desk
    const signTex = createSignTexture('KOMPUTER STOK', 'Pesan Barang Grosir', '#1d4ed8', '#ffffff', this.anisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.34, 0.04),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    sign.position.set(0, 1.85, -0.36);
    group.add(sign);

    group.add(this.createContactShadow(1.7, 1.0, 0.25));
    return { group, monitorMesh };
  }

  // Composite 8-part low-poly articulated customer NPC (bottom-center pivot y=0, shared geos & mats)
  public createCustomerModel(shirtColor: number, hairColor: number): CustomerMeshParts {
    const group = new THREE.Group();

    const skinMat = this.getMat('custSkin', () =>
      new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 })
    );
    const shirtMat = this.getMat(`custShirt:${shirtColor}`, () =>
      new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 })
    );
    const pantsMat = this.getMat('custPants', () =>
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
    );
    const hairMat = this.getMat(`custHair:${hairColor}`, () =>
      new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 })
    );
    const shoeMat = this.getMat('custShoe', () =>
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 })
    );

    const legGeo = this.getGeo('custLegGeo', () => new THREE.BoxGeometry(0.16, 0.64, 0.16));
    const shoeGeo = this.getGeo('custShoeGeo', () => new THREE.BoxGeometry(0.17, 0.1, 0.23));

    // Legs (pivoted at hip y=0.72)
    const makeLeg = (xOffset: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 0.72, 0);
      const legMesh = new THREE.Mesh(legGeo, pantsMat);
      legMesh.position.y = -0.32;
      legMesh.castShadow = true;
      pivot.add(legMesh);

      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.67, 0.03);
      pivot.add(shoe);
      return pivot;
    };

    const leftLeg = makeLeg(-0.11);
    const rightLeg = makeLeg(0.11);
    group.add(leftLeg, rightLeg);

    // Torso
    const torso = new THREE.Mesh(
      this.getGeo('custTorsoGeo', () => new THREE.BoxGeometry(0.42, 0.56, 0.24)),
      shirtMat
    );
    torso.position.y = 1.0;
    torso.castShadow = true;
    group.add(torso);

    // Arms (pivoted at shoulder y=1.22)
    const sleeveGeo = this.getGeo('custSleeveGeo', () => new THREE.BoxGeometry(0.13, 0.22, 0.14));
    const forearmGeo = this.getGeo('custForearmGeo', () => new THREE.BoxGeometry(0.11, 0.28, 0.11));
    const makeArm = (xOffset: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 1.22, 0);
      const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
      sleeve.position.y = -0.11;
      pivot.add(sleeve);

      const forearm = new THREE.Mesh(forearmGeo, skinMat);
      forearm.position.y = -0.34;
      pivot.add(forearm);
      return pivot;
    };

    const leftArm = makeArm(-0.29);
    const rightArm = makeArm(0.29);
    group.add(leftArm, rightArm);

    // Head + Hair
    const head = new THREE.Mesh(
      this.getGeo('custHeadGeo', () => new THREE.BoxGeometry(0.28, 0.28, 0.28)),
      skinMat
    );
    head.position.y = 1.44;
    head.castShadow = true;
    group.add(head);

    const hair = new THREE.Mesh(
      this.getGeo('custHairGeo', () => new THREE.BoxGeometry(0.3, 0.11, 0.3)),
      hairMat
    );
    hair.position.set(0, 1.56, -0.01);
    group.add(hair);

    // Eyes
    const eyeGeo = this.getGeo('custEyeGeo', () => new THREE.BoxGeometry(0.04, 0.04, 0.02));
    const eyeL = new THREE.Mesh(eyeGeo, shoeMat);
    eyeL.position.set(-0.06, 1.46, 0.14);
    const eyeR = new THREE.Mesh(eyeGeo, shoeMat);
    eyeR.position.set(0.06, 1.46, 0.14);
    group.add(eyeL, eyeR);

    // Shopping basket carried in front/right hand
    const basketGroup = new THREE.Group();
    basketGroup.position.set(0, 0.78, 0.34);
    const basketBody = new THREE.Mesh(
      this.getGeo('custBasketGeo', () => new THREE.BoxGeometry(0.34, 0.2, 0.26)),
      this.getMat('custBasketMat', () =>
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
      )
    );
    basketGroup.add(basketBody);

    const basketItemsGroup = new THREE.Group();
    basketItemsGroup.position.y = 0.04;
    basketGroup.add(basketItemsGroup);
    group.add(basketGroup);

    // Floating status badge above head (subtle indicator when waiting)
    const statusMesh = new THREE.Mesh(
      this.getGeo('custStatusGeo', () => new THREE.OctahedronGeometry(0.08, 0)),
      this.getMat('custStatusMat', () =>
        new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x16a34a,
          emissiveIntensity: 0.4,
        })
      )
    );
    statusMesh.position.y = 1.85;
    statusMesh.visible = false;
    group.add(statusMesh);

    // Floating reaction speech bubble sprite above head
    const reactionCanvas = document.createElement('canvas');
    reactionCanvas.width = 384;
    reactionCanvas.height = 112;
    const reactionTexture = new THREE.CanvasTexture(reactionCanvas);
    reactionTexture.colorSpace = THREE.SRGBColorSpace;
    const reactionMat = new THREE.SpriteMaterial({
      map: reactionTexture,
      transparent: true,
      depthWrite: false,
      opacity: 1,
    });
    const reactionSprite = new THREE.Sprite(reactionMat);
    reactionSprite.position.set(0, 2.02, 0);
    reactionSprite.scale.set(1.22, 0.36, 1);
    reactionSprite.visible = false;
    group.add(reactionSprite);

    group.add(this.createContactShadow(0.65, 0.65, 0.35));

    return {
      group,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      basketGroup,
      basketItemsGroup,
      statusMesh,
      reactionSprite,
      reactionCanvas,
      reactionTexture,
    };
  }

  // Twin-door illuminated beverage cooler (2.4m wide x 0.8m deep x 2.35m tall, bottom pivot y=0)
  public createBeverageChiller(): THREE.Group {
    const group = new THREE.Group();
    const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.15 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
    const glowInteriorMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    });

    // Outer insulated shell (back, top, sides, bottom vent)
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.35, 0.1), cabinetMat);
    back.position.set(0, 1.175, -0.35);
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    [-1.14, 1.14].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 0.78), cabinetMat);
      side.position.set(sx, 1.175, 0);
      side.castShadow = true;
      group.add(side);
    });

    const lowerVent = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.32, 0.78), darkTrimMat);
    lowerVent.position.set(0, 0.16, 0);
    group.add(lowerVent);

    const interiorBack = new THREE.Mesh(new THREE.PlaneGeometry(2.14, 1.62), glowInteriorMat);
    interiorBack.position.set(0, 1.16, -0.29);
    group.add(interiorBack);

    // Top illuminated header canopy
    const headerBox = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.34, 0.8), darkTrimMat);
    headerBox.position.set(0, 2.18, 0.01);
    headerBox.castShadow = true;
    group.add(headerBox);

    const headerTex = createSignTexture('MINUMAN DINGIN', 'Segar & Siap Minum', '#0284c7', '#ffffff', this.anisotropy);
    const headerFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.26, 0.26),
      new THREE.MeshStandardMaterial({
        map: headerTex,
        emissive: 0xffffff,
        emissiveMap: headerTex,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    headerFace.position.set(0, 2.18, 0.415);
    group.add(headerFace);

    // 4 interior wire shelves + instanced colorful drink bottles
    const bottleGeo = new THREE.CylinderGeometry(0.042, 0.045, 0.22, 8);
    const bottleMat = new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.1 });
    const cols = 12;
    const shelfYs = [0.46, 0.86, 1.26, 1.66];
    const bottles = new THREE.InstancedMesh(bottleGeo, bottleMat, shelfYs.length * cols * 2);
    const dummy = new THREE.Object3D();
    const palette = [
      new THREE.Color(0x0ea5e9),
      new THREE.Color(0x22c55e),
      new THREE.Color(0xf97316),
      new THREE.Color(0xef4444),
      new THREE.Color(0xfacc15),
    ];

    let idx = 0;
    shelfYs.forEach((sy, sIdx) => {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.025, 0.58), chromeMat);
      rack.position.set(0, sy, -0.02);
      group.add(rack);

      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < cols; c++) {
          const bx = -0.94 + c * 0.17;
          const bz = -0.14 + r * 0.16;
          dummy.position.set(bx, sy + 0.125, bz);
          dummy.scale.set(1, 0.9 + ((c + sIdx) % 3) * 0.08, 1);
          dummy.updateMatrix();
          bottles.setMatrixAt(idx, dummy.matrix);
          bottles.setColorAt(idx, palette[(c + sIdx) % palette.length]);
          idx++;
        }
      }
    });
    bottles.instanceMatrix.needsUpdate = true;
    if (bottles.instanceColor) bottles.instanceColor.needsUpdate = true;
    bottles.computeBoundingSphere();
    group.add(bottles);

    // Twin glass door frames + vertical handles
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.25,
      depthWrite: false,
    });
    [-0.56, 0.56].forEach((dx, dIdx) => {
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.6), glassMat);
      glassPane.position.set(dx, 1.16, 0.38);
      group.add(glassPane);

      const frameBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.66, 0.04), darkTrimMat);
      frameBar.position.set(dx + (dIdx === 0 ? 0.52 : -0.52), 1.16, 0.39);
      group.add(frameBar);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), chromeMat);
      handle.position.set(dx + (dIdx === 0 ? 0.44 : -0.44), 1.18, 0.425);
      group.add(handle);
    });

    group.add(this.createContactShadow(2.6, 0.95, 0.3));
    return group;
  }

  // Rustic wooden fresh produce & fruit display stand (2.5m wide x 0.82m deep, bottom pivot y=0)
  public createProduceStand(): THREE.Group {
    const group = new THREE.Group();
    const woodTex = createWoodGrainTexture(this.anisotropy);
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const awningTex = createAwningTexture(this.anisotropy);

    // Base cabinet
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.78, 0.82), woodMat);
    base.position.y = 0.39;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Slanted display deck + divider slats
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.06, 0.78), darkWoodMat);
    deck.position.set(0, 0.86, 0.02);
    deck.rotation.x = 0.22;
    group.add(deck);

    // 2 canopy posts + header + striped awning
    [-1.16, 1.16].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), darkWoodMat);
      post.position.set(px, 1.5, -0.34);
      post.castShadow = true;
      group.add(post);
    });

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.58, 0.06, 0.92),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.65 })
    );
    awning.position.set(0, 2.15, 0.02);
    awning.rotation.x = 0.24;
    awning.castShadow = true;
    group.add(awning);

    const signTex = createSignTexture('BUAH & ROTI SEGAR', 'Dipetik Setiap Pagi', '#15803d', '#fef9c3', this.anisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.26, 0.05),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    sign.position.set(0, 1.82, -0.3);
    group.add(sign);

    // 3 wooden crates filled with colorful apples, oranges, and green melons (InstancedMesh)
    const crateOffsets = [-0.78, 0, 0.78];
    const fruitGeo = new THREE.SphereGeometry(0.068, 10, 8);
    const fruitMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.02 });
    const fruits = new THREE.InstancedMesh(fruitGeo, fruitMat, 3 * 12);
    const dummy = new THREE.Object3D();
    const crateColors = [
      new THREE.Color(0xdc2626), // Red apples
      new THREE.Color(0xf97316), // Oranges
      new THREE.Color(0x65a30d), // Green apples/pears
    ];

    let fIdx = 0;
    crateOffsets.forEach((cx, cIdx) => {
      const crateBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.56), woodMat);
      crateBox.position.set(cx, 0.94, 0.04);
      crateBox.rotation.x = 0.22;
      group.add(crateBox);

      for (let r = 0; r < 3; r++) {
        for (let col = 0; col < 4; col++) {
          const lx = cx + (col - 1.5) * 0.145;
          const lz = -0.1 + r * 0.14;
          const ly = 1.03 - lz * 0.22;
          dummy.position.set(lx, ly, lz);
          dummy.scale.set(1, 0.92, 1);
          dummy.updateMatrix();
          fruits.setMatrixAt(fIdx, dummy.matrix);
          fruits.setColorAt(fIdx, crateColors[cIdx]);
          fIdx++;
        }
      }
    });
    fruits.instanceMatrix.needsUpdate = true;
    if (fruits.instanceColor) fruits.instanceColor.needsUpdate = true;
    fruits.computeBoundingSphere();
    group.add(fruits);

    group.add(this.createContactShadow(2.7, 1.05, 0.28));
    return group;
  }

  // Sliding glass-top ice cream chest freezer (2.0m wide x 0.8m deep, bottom pivot y=0)
  public createIceCreamFreezer(): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.2 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.82, 0.82), bodyMat);
    body.position.y = 0.41;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.1, 0.86), rimMat);
    rim.position.y = 0.84;
    group.add(rim);

    const signTex = createSignTexture('ES KRIM SEGAR', 'Cokelat · Stroberi · Vanila', '#0284c7', '#ffffff', this.anisotropy);
    const frontBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.78, 0.34),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    frontBanner.position.set(0, 0.46, 0.415);
    group.add(frontBanner);

    // Colorful ice cream tubs inside under glass lid
    const tubColors = [0xf43f5e, 0xfef08a, 0x78350f, 0x4ade80, 0x38bdf8, 0xc084fc];
    tubColors.forEach((col, i) => {
      const tub = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.12, 0.56),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })
      );
      tub.position.set(-0.76 + i * 0.304, 0.78, 0);
      group.add(tub);
    });

    const glassTop = new THREE.Mesh(
      new THREE.PlaneGeometry(1.88, 0.68),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.32,
        roughness: 0.08,
        metalness: 0.2,
        depthWrite: false,
      })
    );
    glassTop.rotation.x = -Math.PI / 2;
    glassTop.position.y = 0.895;
    group.add(glassTop);

    group.add(this.createContactShadow(2.2, 1.0, 0.28));
    return group;
  }

  // Potted botanical indoor plant (composite multi-leaf group, bottom pivot y=0)
  public createIndoorPlant(variant: 'tall' | 'medium' = 'tall'): THREE.Group {
    const group = new THREE.Group();
    const scale = variant === 'tall' ? 1.05 : 0.78;
    const potMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.75 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.95 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55, side: THREE.DoubleSide });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5, side: THREE.DoubleSide });

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 12), potMat);
    pot.position.y = 0.18;
    pot.castShadow = true;
    pot.receiveShadow = true;
    group.add(pot);

    const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), potMat);
    potRim.position.y = 0.35;
    group.add(potRim);

    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 10), soilMat);
    soil.position.y = 0.34;
    group.add(soil);

    const leafCount = 9;
    for (let i = 0; i < leafCount; i++) {
      const angle = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.2;
      const tier = i % 2;
      const stemPivot = new THREE.Group();
      stemPivot.position.y = 0.34;
      stemPivot.rotation.y = angle;

      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, tier === 0 ? 0.62 : 0.48, 5),
        tier === 0 ? leafMat1 : leafMat2
      );
      leaf.position.set(0, tier === 0 ? 0.34 : 0.26, tier === 0 ? 0.12 : 0.18);
      leaf.rotation.x = tier === 0 ? 0.42 : 0.72;
      leaf.scale.set(1.2, 1, 0.25);
      leaf.castShadow = true;
      stemPivot.add(leaf);
      group.add(stemPivot);
    }

    group.scale.setScalar(scale);
    group.add(this.createContactShadow(0.55 * scale, 0.55 * scale, 0.28));
    return group;
  }

  // Stacked shopping baskets on chrome stand near store entrance
  public createBasketStack(): THREE.Group {
    const group = new THREE.Group();
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
    const basketMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 });

    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.4), chromeMat);
    standBase.position.y = 0.03;
    group.add(standBase);

    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.11, 0.32),
        i % 2 === 0 ? basketMat : accentMat
      );
      b.position.y = 0.12 + i * 0.09;
      b.castShadow = true;
      group.add(b);
    }

    const handlePost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 8), chromeMat);
    handlePost.position.set(0, 0.45, -0.2);
    group.add(handlePost);

    const topSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.18, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 })
    );
    topSign.position.set(0, 0.94, -0.2);
    group.add(topSign);

    group.add(this.createContactShadow(0.6, 0.5, 0.28));
    return group;
  }

  // Folding steel hand-trolley for warehouse corner
  public createWarehouseTrolley(): THREE.Group {
    const group = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4, metalness: 0.55 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });

    const platform = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.84), frameMat);
    platform.position.y = 0.14;
    platform.castShadow = true;
    group.add(platform);

    [
      [-0.22, -0.34],
      [0.22, -0.34],
      [-0.22, 0.34],
      [0.22, 0.34],
    ].forEach(([wx, wz]) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 10), rubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.065, wz);
      group.add(wheel);
    });

    [-0.24, 0.24].forEach((hx) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 8), frameMat);
      bar.position.set(hx, 0.56, -0.38);
      group.add(bar);
    });

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.52, 8), rubberMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0, 0.98, -0.38);
    group.add(grip);

    group.add(this.createContactShadow(0.68, 0.95, 0.25));
    return group;
  }

  // Wall-mounted Fire Extinguisher (APAR)
  public createFireExtinguisher(): THREE.Group {
    const group = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.35 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.4 });

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 12), redMat);
    tank.position.y = 0.23;
    tank.castShadow = true;
    group.add(tank);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), redMat);
    dome.position.y = 0.46;
    group.add(dome);

    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.08, 8), blackMat);
    valve.position.y = 0.56;
    group.add(valve);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 8), blackMat);
    horn.position.set(0.08, 0.36, 0.04);
    horn.rotation.x = 0.4;
    group.add(horn);

    return group;
  }

  // Swivel office chair for the computer desk
  public createOfficeChair(): THREE.Group {
    const group = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.75 });
    const fabricMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), metalMat);
    stem.position.y = 0.24;
    group.add(stem);

    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.28), metalMat);
      leg.position.set(Math.sin(angle) * 0.14, 0.06, Math.cos(angle) * 0.14);
      leg.rotation.y = angle;
      group.add(leg);
    }

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), fabricMat);
    seat.position.y = 0.45;
    seat.castShadow = true;
    group.add(seat);

    const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.04), metalMat);
    backPost.position.set(0, 0.65, -0.22);
    group.add(backPost);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.07), fabricMat);
    backrest.position.set(0, 0.82, -0.2);
    backrest.castShadow = true;
    group.add(backrest);

    group.add(this.createContactShadow(0.6, 0.6, 0.26));
    return group;
  }

  // Split AC wall unit
  public createAcUnit(): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.08 });
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 0.24), bodyMat);
    body.castShadow = true;
    group.add(body);

    const vent = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.06), ventMat);
    vent.position.set(0, -0.1, 0.11);
    group.add(vent);

    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.02, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.9 })
    );
    led.position.set(0.44, -0.02, 0.122);
    group.add(led);

    return group;
  }

  // Wall clock with dynamic rotating hands
  public createWallClock(): {
    group: THREE.Group;
    hourHand: THREE.Object3D;
    minuteHand: THREE.Object3D;
  } {
    const group = new THREE.Group();
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.05, 24),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35, metalness: 0.3 })
    );
    rim.rotation.x = Math.PI / 2;
    group.add(rim);

    const faceTex = createClockFaceTexture(this.anisotropy);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 24),
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.3 })
    );
    face.position.z = 0.027;
    group.add(face);

    const handMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    const hourHand = new THREE.Group();
    hourHand.position.z = 0.032;
    const hMesh = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.008), handMat);
    hMesh.position.y = 0.05;
    hourHand.add(hMesh);
    group.add(hourHand);

    const minuteHand = new THREE.Group();
    minuteHand.position.z = 0.036;
    const mMesh = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.18, 0.008), handMat);
    mMesh.position.y = 0.08;
    minuteHand.add(mMesh);
    group.add(minuteHand);

    return { group, hourHand, minuteHand };
  }

  // Striped storefront awning + decorative outdoor planters, bench, streetlamp, road details & across-the-street shophouses
  public createOutdoorStorefront(): THREE.Group {
    const group = new THREE.Group();

    // 1. Striped fabric canopy awning spanning the storefront (Z = 6.6 .. 7.75, Y = 2.65)
    const awningTex = createAwningTexture(this.anisotropy);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(14.8, 0.08, 1.35),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.7 })
    );
    awning.position.set(0, 2.7, 7.15);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    group.add(awning);

    const awningTrim = new THREE.Mesh(
      new THREE.BoxGeometry(14.8, 0.18, 0.04),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.7 })
    );
    awningTrim.position.set(0, 2.45, 7.8);
    group.add(awningTrim);

    // 2. Sidewalk curbstone & brick border
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const curb = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 0.28), curbMat);
    curb.position.set(0, 0.05, 10.95);
    group.add(curb);

    // 3. Flanking entrance planters with lush green shrubs
    const planterMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 });
    const blossomMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 });
    [-2.05, 2.05].forEach((px) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.55), planterMat);
      box.position.set(px, 0.21, 7.05);
      box.castShadow = true;
      group.add(box);

      [-0.25, 0, 0.25].forEach((sx, si) => {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), shrubMat);
        bush.position.set(px + sx, 0.52 + (si === 1 ? 0.06 : 0), 7.05);
        group.add(bush);
      });
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), blossomMat);
      flower.position.set(px, 0.74, 7.12);
      group.add(flower);
    });

    // 4. Outdoor park bench on left sidewalk
    const benchWood = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 });
    const benchIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
    const benchGroup = new THREE.Group();
    benchGroup.position.set(-4.4, 0, 8.6);
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.46), benchWood);
    bSeat.position.y = 0.44;
    bSeat.castShadow = true;
    benchGroup.add(bSeat);
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.36, 0.06), benchWood);
    bBack.position.set(0, 0.72, -0.2);
    bBack.rotation.x = -0.15;
    benchGroup.add(bBack);
    [-0.65, 0.65].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.42), benchIron);
      leg.position.set(lx, 0.22, 0);
      benchGroup.add(leg);
    });
    group.add(benchGroup);

    // 5. Streetlamp on right sidewalk
    const lampGroup = new THREE.Group();
    lampGroup.position.set(4.5, 0, 9.8);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.8, 10), benchIron);
    lampPole.position.y = 1.9;
    lampPole.castShadow = true;
    lampGroup.add(lampPole);
    const lampHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfde047,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    lampHead.position.y = 3.92;
    lampGroup.add(lampHead);
    group.add(lampGroup);

    // 6. Road dashed center markings & pedestrian zebra stripes
    const roadLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
    for (let x = -14; x <= 14; x += 3.2) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.18), roadLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.002, 16.0);
      group.add(dash);
    }
    for (let i = -2; i <= 2; i++) {
      const zebra = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.4), roadLineMat);
      zebra.rotation.x = -Math.PI / 2;
      zebra.position.set(i * 0.72, 0.003, 12.6);
      group.add(zebra);
    }

    // 7. Across-the-street stylized neighborhood shophouses so front window view feels rich & alive
    const buildings = [
      { x: -9.5, w: 6.8, h: 6.2, color: 0xfef3c7, trim: 0xd97706 },
      { x: 0, w: 7.4, h: 7.4, color: 0xe0f2fe, trim: 0x0284c7 },
      { x: 9.8, w: 6.6, h: 5.8, color: 0xfce7f3, trim: 0xdb2777 },
    ];
    const winGlassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.2, metalness: 0.3 });
    buildings.forEach((b) => {
      const bGroup = new THREE.Group();
      bGroup.position.set(b.x, 0, 24.5);

      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, 4.5),
        new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.85 })
      );
      shell.position.y = b.h / 2;
      bGroup.add(shell);

      const roofBand = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.3, 0.45, 4.7),
        new THREE.MeshStandardMaterial({ color: b.trim, roughness: 0.65 })
      );
      roofBand.position.y = b.h + 0.2;
      bGroup.add(roofBand);

      // Simple upper floor windows
      [-1.8, 0, 1.8].forEach((wx) => {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), winGlassMat);
        win.rotation.y = Math.PI;
        win.position.set(wx, b.h * 0.62, -2.27);
        bGroup.add(win);
      });

      group.add(bGroup);
    });

    return group;
  }
}

