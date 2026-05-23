/**
 * FRACTAL TREE GENERATOR - ENGINE
 * Highly optimized recursive rendering with bone-sway physics and growth animation.
 */

class FractalTreeApp {
  constructor() {
    this.canvas = document.getElementById('tree-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    // UI Elements
    this.btnGenerate = document.getElementById('generate-btn');
    this.selectPreset = document.getElementById('preset-select');
    this.selectTheme = document.getElementById('theme-select');
    this.toggleWind = document.getElementById('wind-toggle');
    this.toggleGrowth = document.getElementById('growth-toggle');
    
    // Parameters Sliders & Values
    this.sliders = {
      depth: { input: document.getElementById('param-depth'), val: document.getElementById('val-depth'), suffix: '' },
      angle: { input: document.getElementById('param-angle'), val: document.getElementById('val-angle'), suffix: '°' },
      scale: { input: document.getElementById('param-scale'), val: document.getElementById('val-scale'), suffix: '' },
      thickness: { input: document.getElementById('param-thickness'), val: document.getElementById('val-thickness'), suffix: 'px' },
      randomness: { input: document.getElementById('param-randomness'), val: document.getElementById('val-randomness'), suffix: '%' },
      leafSize: { input: document.getElementById('param-leaf-size'), val: document.getElementById('val-leaf-size'), suffix: 'px' }
    };

    // Stats Elements
    this.statBranches = document.getElementById('stat-branches');
    this.statTime = document.getElementById('stat-time');
    this.interactionHint = document.getElementById('interaction-hint');

    // App State
    this.treeData = null;       // Pre-generated bone structure of the current tree
    this.growthProgress = 0.0;  // 0.0 to 1.0
    this.isGrowing = false;
    this.globalTime = 0;
    this.windAngle = 0;
    this.windForce = 0.05;       // Current base wind force
    this.targetWindForce = 0.05;
    this.windDirection = 0;     // -1 (Left) to 1 (Right)
    this.targetWindDirection = 0;
    this.isDragging = false;
    this.stats = { branches: 0, renderTime: 0 };
    
    // Config Presets
    this.presets = {
      'cherry-blossom': { depth: 9, angle: 24, scale: 0.74, thickness: 12, randomness: 22, leafSize: 7, theme: 'dark-slate' },
      'pine': { depth: 9, angle: 32, scale: 0.72, thickness: 14, randomness: 42, leafSize: 3, theme: 'midnight-blue' },
      'winter': { depth: 10, angle: 20, scale: 0.77, thickness: 10, randomness: 12, leafSize: 0, theme: 'monochrome-dark' },
      'mystic': { depth: 9, angle: 34, scale: 0.73, thickness: 9, randomness: 28, leafSize: 5, theme: 'monochrome-dark' },
      'symmetric': { depth: 10, angle: 30, scale: 0.69, thickness: 11, randomness: 0, leafSize: 0, theme: 'monochrome-light' }
    };

    // Colors determined by selected CSS Theme
    this.colors = {
      tree: '#E2E8F0',
      leaf: '#48BB78',
      accent: '#00E676'
    };

    this.init();
  }

  init() {
    this.setupEventListeners();
    this.handleResize();
    this.loadColorsFromCSS();
    this.applyPreset(this.selectPreset.value, false); // Initial build without skipping growth animation
    
    // Show interaction hint briefly
    setTimeout(() => {
      this.interactionHint.classList.add('visible');
      setTimeout(() => {
        this.interactionHint.classList.remove('visible');
      }, 5000);
    }, 1500);

    // Start Animation loop
    this.animate();
  }

  // Retrieve actual styles from CSS custom properties
  loadColorsFromCSS() {
    const computedStyle = getComputedStyle(document.body);
    this.colors.tree = computedStyle.getPropertyValue('--tree-color').trim() || '#E2E8F0';
    this.colors.leaf = computedStyle.getPropertyValue('--leaf-color').trim() || '#48BB78';
    this.colors.accent = computedStyle.getPropertyValue('--accent-color').trim() || '#00E676';
  }

  setupEventListeners() {
    // Resize
    window.addEventListener('resize', () => this.handleResize());

    // Generate Button
    this.btnGenerate.addEventListener('click', () => this.generateNewTree());

    // Preset Selection
    this.selectPreset.addEventListener('change', (e) => {
      this.applyPreset(e.target.value, false);
    });

    // Theme Selection
    this.selectTheme.addEventListener('change', (e) => {
      document.body.className = `theme-${e.target.value}`;
      this.loadColorsFromCSS();
      this.render();
    });

    // Dynamic checkboxes
    this.toggleWind.addEventListener('change', () => this.render());
    this.toggleGrowth.addEventListener('change', () => {
      if (this.toggleGrowth.checked) {
        this.startGrowthAnimation();
      } else {
        this.growthProgress = 1.0;
        this.isGrowing = false;
        this.render();
      }
    });

    // Wire up sliders
    Object.keys(this.sliders).forEach(key => {
      const slider = this.sliders[key];
      slider.input.addEventListener('input', (e) => {
        slider.val.textContent = e.target.value + slider.suffix;
        
        // Rebuild tree structure on structural slider changes
        // For smoother interactions, we regenerate the skeletal tree structure in real-time
        this.generateTreeDataFromUI();
        this.render();
      });
    });

    // Mouse drag interaction for Wind manipulation
    const handleDragStart = (e) => {
      this.isDragging = true;
      this.updateWindFromMouse(e);
      this.interactionHint.classList.add('visible');
      this.interactionHint.querySelector('span').textContent = '風を操っています';
    };

    const handleDragMove = (e) => {
      if (!this.isDragging) return;
      this.updateWindFromMouse(e);
    };

    const handleDragEnd = () => {
      this.isDragging = false;
      this.targetWindForce = 0.05; // Reset to default breeze
      this.targetWindDirection = 0;
      this.interactionHint.classList.remove('visible');
      setTimeout(() => {
        if (!this.isDragging) {
          this.interactionHint.querySelector('span').textContent = 'ドラッグで風の強さと向きを変化させられます';
        }
      }, 500);
    };

    this.canvas.addEventListener('mousedown', handleDragStart);
    window.addEventListener('mousemove', handleDragMove);
    window.addEventListener('mouseup', handleDragEnd);

    // Touch support
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) handleDragStart(e.touches[0]);
    });
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1) handleDragMove(e.touches[0]);
    });
    window.addEventListener('touchend', handleDragEnd);
  }

  updateWindFromMouse(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Normalized position relative to center of screen
    const centerX = rect.width / 2;
    const dx = (x - centerX) / centerX; // -1.0 (left) to 1.0 (right)
    const dy = (rect.height - y) / rect.height; // 0.0 (bottom) to 1.0 (top)

    this.targetWindDirection = dx * 1.5; // Amplify direction
    this.targetWindForce = Math.max(0.01, dy * 0.4); // Force based on height dragged
  }

  handleResize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    
    this.ctx.scale(dpr, dpr);
    
    // Update layout width/height style
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;

    // Re-render when size changes
    if (this.treeData) {
      this.render();
    }
  }

  applyPreset(presetKey, skipAnimation = false) {
    const config = this.presets[presetKey];
    if (!config) return;

    // Apply values to UI inputs
    Object.keys(config).forEach(key => {
      if (this.sliders[key]) {
        const slider = this.sliders[key];
        slider.input.value = config[key];
        slider.val.textContent = config[key] + slider.suffix;
      }
    });

    // Apply color theme
    if (config.theme) {
      this.selectTheme.value = config.theme;
      document.body.className = `theme-${config.theme}`;
      this.loadColorsFromCSS();
    }

    // Build skeletal tree
    this.generateTreeDataFromUI();

    if (this.toggleGrowth.checked && !skipAnimation) {
      this.startGrowthAnimation();
    } else {
      this.growthProgress = 1.0;
      this.isGrowing = false;
      this.render();
    }
  }

  generateTreeDataFromUI() {
    const depth = parseInt(this.sliders.depth.input.value);
    const angleDegree = parseFloat(this.sliders.angle.input.value);
    const scale = parseFloat(this.sliders.scale.input.value);
    const thickness = parseFloat(this.sliders.thickness.input.value);
    const randomness = parseFloat(this.sliders.randomness.input.value) / 100;
    const leafSize = parseFloat(this.sliders.leafSize.input.value);

    const startX = 0;
    const startY = 0;
    const startLength = this.canvas.clientHeight * 0.22; // Base length proportional to screen height

    // We build the tree structure around a seed or pre-calculated random factor
    // so it doesn't warp when rendering dynamic sways.
    let nodeCount = 0;

    const buildNode = (len, thick, d, sideIdx) => {
      nodeCount++;
      const isLeaf = d === 1 || len < 6;

      // Calculate localized noise offsets that persist
      // We use simple deterministic pseudo-random offsets based on depth and sideIdx
      const seedVal = Math.sin(d * 4325.23 + sideIdx * 9482.91) * 7.58;
      const angleNoise = (seedVal - Math.floor(seedVal)) * 2 - 1; // -1 to 1
      
      const seedVal2 = Math.cos(d * 8329.12 + sideIdx * 1928.32) * 5.23;
      const lengthNoise = (seedVal2 - Math.floor(seedVal2)) * 2 - 1; // -1 to 1

      // Asymmetric scale factor for zen-pine preset to make it organic
      const isZenPine = this.selectPreset.value === 'pine';
      let leftScaleOffset = 0;
      let rightScaleOffset = 0;
      let angleAsymmetry = 0;

      if (isZenPine) {
        // Pine trees are typically wind-swept or asymmetric
        leftScaleOffset = -0.05;
        rightScaleOffset = 0.08;
        angleAsymmetry = 0.08; // slightly lean
      }

      // Generate child structures recursively
      const children = [];
      if (d > 1 && !isLeaf) {
        // We always branch into two (left and right)
        // Child 1 (Left Branch)
        const leftRandAngle = angleNoise * randomness * 0.6;
        const leftRandScale = lengthNoise * randomness * 0.15;
        
        const leftAngle = -(angleDegree * Math.PI / 180) + leftRandAngle + angleAsymmetry;
        const leftLen = len * (scale + leftRandScale + leftScaleOffset);
        const leftThick = Math.max(0.8, thick * 0.72);
        
        children.push(buildNode(leftLen, leftThick, d - 1, sideIdx * 2 + 1));

        // Child 2 (Right Branch)
        const rightRandAngle = -angleNoise * randomness * 0.6; // anti-correlated for natural spread
        const rightRandScale = -lengthNoise * randomness * 0.15;

        const rightAngle = (angleDegree * Math.PI / 180) + rightRandAngle + angleAsymmetry;
        const rightLen = len * (scale + rightRandScale + rightScaleOffset);
        const rightThick = Math.max(0.8, thick * 0.72);
        
        children.push(buildNode(rightLen, rightThick, d - 1, sideIdx * 2 + 2));

        // Occasional third central branch for rich trees (only if randomness is higher and depth is middle)
        if (randomness > 0.25 && d > 3 && d < 7 && (seedVal * 100 % 10 > 7.5)) {
          const centerAngle = (seedVal * 0.1) * randomness;
          const centerLen = len * (scale * 0.65);
          const centerThick = thick * 0.5;
          children.push(buildNode(centerLen, centerThick, d - 1, sideIdx * 2 + 3));
        }
      }

      return {
        length: len,
        baseThickness: thick,
        depth: d,
        angleOffset: (sideIdx === 0) ? 0 : (sideIdx % 2 === 1 ? -1 : 1), // standard side indicator
        localAngle: (sideIdx === 0) ? -Math.PI / 2 : 0, // Root goes straight up, children compute relatively
        branchAngle: (sideIdx === 0) ? 0 : (sideIdx % 2 === 1 ? -(angleDegree * Math.PI / 180) : (angleDegree * Math.PI / 180)),
        randomAngleOffset: angleNoise * randomness * 0.6,
        isLeaf: isLeaf,
        children: children,
        leafSize: leafSize * (0.6 + Math.abs(lengthNoise) * 0.8),
        leafColorOffset: Math.floor(Math.abs(seedVal * 30)) // Persistent color variance for foliage
      };
    };

    // Build the skeleton tree starting at depth
    this.treeData = buildNode(startLength, thickness, depth, 0);
    this.stats.branches = nodeCount;
    this.statBranches.textContent = nodeCount.toLocaleString();
  }

  generateNewTree() {
    // Randomize sliders within beautiful ranges to create a new unique tree
    this.sliders.angle.input.value = Math.floor(18 + Math.random() * 26); // 18 - 44 deg
    this.sliders.scale.input.value = (0.68 + Math.random() * 0.10).toFixed(2); // 0.68 - 0.78
    this.sliders.thickness.input.value = Math.floor(9 + Math.random() * 8); // 9 - 16px
    this.sliders.randomness.input.value = Math.floor(10 + Math.random() * 35); // 10 - 45%
    this.sliders.leafSize.input.value = (4 + Math.random() * 6).toFixed(1); // 4 - 10px

    // Select suitable preset name to clear custom visual markers
    this.selectPreset.value = 'cherry-blossom'; // Temporary fallback name

    // Update UI slider values
    Object.keys(this.sliders).forEach(key => {
      const slider = this.sliders[key];
      slider.val.textContent = slider.input.value + slider.suffix;
    });

    this.generateTreeDataFromUI();

    if (this.toggleGrowth.checked) {
      this.startGrowthAnimation();
    } else {
      this.growthProgress = 1.0;
      this.render();
    }
  }

  startGrowthAnimation() {
    this.isGrowing = true;
    this.growthProgress = 0.0;
  }

  animate() {
    // Dynamic physics / timer update
    this.globalTime += 0.015;

    // Linear interpolate wind parameters for buttery smooth response
    this.windForce += (this.targetWindForce - this.windForce) * 0.1;
    this.windDirection += (this.targetWindDirection - this.windDirection) * 0.1;

    // Calculate periodic wind sway angle using sine/cosine compounding
    if (this.toggleWind.checked) {
      // Wind is a combination of a steady breeze (windDirection) + turbulent gusts
      const gust = Math.sin(this.globalTime * 2.5) * Math.cos(this.globalTime * 0.8) * 0.5;
      const baseSway = Math.sin(this.globalTime * 1.2) * 0.5;
      this.windAngle = (this.windDirection * 0.15) + (baseSway + gust) * this.windForce;
    } else {
      this.windAngle += (0 - this.windAngle) * 0.15; // smooth return to center
    }

    // Progress Growth Animation
    if (this.isGrowing) {
      // Smooth growth transition (starts fast, slows down at the end)
      const step = 0.025 * (1.05 - this.growthProgress);
      this.growthProgress += Math.max(0.005, step);
      if (this.growthProgress >= 1.0) {
        this.growthProgress = 1.0;
        this.isGrowing = false;
      }
      this.render();
    } else if (this.toggleWind.checked || Math.abs(this.windAngle) > 0.001) {
      // Render continuously only if there is wind motion
      this.render();
    }

    requestAnimationFrame(() => this.animate());
  }

  render() {
    const startTime = performance.now();

    // Clear Canvas with absolute solid color (no gradients)
    this.ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg-color').trim();
    this.ctx.fillRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);

    if (!this.treeData) return;

    // Base position: bottom center of canvas
    const startX = this.canvas.clientWidth / 2;
    const startY = this.canvas.clientHeight * 0.85;

    this.ctx.save();
    this.ctx.translate(startX, startY);

    // Recursively draw skeletal nodes
    this.drawTreeNode(this.treeData, -Math.PI / 2, this.growthProgress);

    this.ctx.restore();

    // Calculate rendering efficiency stats
    const duration = performance.now() - startTime;
    this.statTime.textContent = `${duration.toFixed(1)} ms`;
  }

  /**
   * Draws a pre-computed tree node and sways it according to wind and growth.
   * @param {Object} node Skeletal tree node data
   * @param {number} parentAngle Direction of parent branch (radians)
   * @param {number} progress Global growth animation state
   */
  drawTreeNode(node, parentAngle, progress) {
    if (progress <= 0.0) return;

    const maxDepth = parseInt(this.sliders.depth.input.value);
    
    // Growth gating: calculate if this node's generation is active
    // Deep branches appear sequentially as progress reaches 1.0
    // Node depth starts at maxDepth (trunk) and goes down to 1 (leaves)
    const nodeGeneration = maxDepth - node.depth + 1; // 1 = trunk, maxDepth = leaves
    const normalizedGen = nodeGeneration / maxDepth; // 0.0 to 1.0
    
    // Each generation gets a window of growth progress
    const genStart = (nodeGeneration - 1) / maxDepth;
    const genEnd = nodeGeneration / maxDepth;
    
    if (progress < genStart) return; // Not grown yet
    
    // Growth factor specifically for this branch segment
    const localProgress = Math.min(1.0, (progress - genStart) / (genEnd - genStart));
    const easeOutCubic = 1 - Math.pow(1 - localProgress, 3);
    
    // Wind force accumulates along the depth of the tree (leaves sway more than trunk)
    const swayFlexibility = (maxDepth - node.depth + 1) * 0.14; // flexible towards the top
    const localWind = this.windAngle * swayFlexibility;

    // Compute final absolute direction
    // For root (depth = maxDepth), we follow straight up. For others, apply relative rotation
    let currentAngle = parentAngle;
    if (node.depth < maxDepth) {
      currentAngle += node.branchAngle + node.randomAngleOffset + localWind;
    } else {
      currentAngle += localWind * 0.3; // trunk shifts slightly at base
    }

    // Determine drawn length based on growth
    const currentLength = node.length * easeOutCubic;
    
    // Branch ending coordinate
    const endX = Math.cos(currentAngle) * currentLength;
    const endY = Math.sin(currentAngle) * currentLength;

    // Draw the Branch line (solid color)
    this.ctx.beginPath();
    this.ctx.moveTo(0, 0);
    this.ctx.lineTo(endX, endY);
    
    // Styled solid color lines.
    // Branch gets slightly thinner and translucent as depth increases
    const alpha = 0.4 + (node.depth / maxDepth) * 0.6; // Trunk is 1.0, twigs are 0.4 opacity
    this.ctx.strokeStyle = this.colors.tree;
    this.ctx.globalAlpha = alpha;
    this.ctx.lineWidth = node.baseThickness;
    this.ctx.lineCap = 'round';
    this.ctx.stroke();
    
    // Draw leaf if terminal twig and progress is complete for this node
    if (node.isLeaf && localProgress >= 0.8 && node.leafSize > 0) {
      this.drawLeaf(endX, endY, node.leafSize, node.leafColorOffset);
    }

    // Recurse into children
    if (node.children.length > 0) {
      this.ctx.save();
      this.ctx.translate(endX, endY);
      
      for (let i = 0; i < node.children.length; i++) {
        this.drawTreeNode(node.children[i], currentAngle, progress);
      }
      
      this.ctx.restore();
    }

    this.ctx.globalAlpha = 1.0; // Reset alpha
  }

  /**
   * Draws a stylistic solid leaf at branch terminals.
   */
  drawLeaf(x, y, size, colorOffset) {
    this.ctx.save();
    this.ctx.translate(x, y);
    this.ctx.globalAlpha = 0.9;
    
    const preset = this.selectPreset.value;
    
    if (preset === 'cherry-blossom') {
      // 🌸 Cherry Blossom petal style: solid pink/crimson hues
      // We vary the pink tone based on leaf's precalculated colorOffset
      const hue = 340 + (colorOffset % 20); // 340 - 360 (Pink range)
      const saturation = 85 + (colorOffset % 15);
      const lightness = 75 + (colorOffset % 10);
      
      this.ctx.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
      
      this.ctx.beginPath();
      // Draw smooth stylistic sakura petal
      this.ctx.ellipse(0, 0, size * 1.2, size * 0.8, Math.PI / 4, 0, Math.PI * 2);
      this.ctx.fill();

      // Delicate pistil dot inside leaf (contrasting accent)
      this.ctx.fillStyle = '#FFF0F5';
      this.ctx.beginPath();
      this.ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
      this.ctx.fill();

    } else if (preset === 'pine') {
      // 🌲 Zen Pine leaf style: fan-out sharp cluster needles
      this.ctx.strokeStyle = this.colors.leaf;
      this.ctx.lineWidth = 1.2;
      this.ctx.globalAlpha = 0.75;
      
      // Fan drawing several sharp lines
      const needleCount = 5;
      for (let i = 0; i < needleCount; i++) {
        const angle = -Math.PI / 2 + ((i - (needleCount - 1) / 2) * 0.35);
        this.ctx.beginPath();
        this.ctx.moveTo(0, 0);
        this.ctx.lineTo(Math.cos(angle) * (size * 2.2), Math.sin(angle) * (size * 2.2));
        this.ctx.stroke();
      }

    } else if (preset === 'mystic') {
      // 🔮 Mystic Purple: solid cyber neon style (glowing violet)
      // Since we don't use gradients, we overlay concentric high-contrast solid shapes
      this.ctx.fillStyle = '#E0B0FF'; // Pale Violet
      this.ctx.beginPath();
      this.ctx.arc(0, 0, size * 1.2, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.fillStyle = '#8A2BE2'; // Deep purple core
      this.ctx.beginPath();
      this.ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2);
      this.ctx.fill();

    } else {
      // Default: clean minimalist organic leaf
      this.ctx.fillStyle = this.colors.leaf;
      
      this.ctx.beginPath();
      this.ctx.moveTo(0, 0);
      // Nice almond leaf shape via quad curves
      this.ctx.quadraticCurveTo(-size, -size * 0.8, 0, -size * 2);
      this.ctx.quadraticCurveTo(size, -size * 0.8, 0, 0);
      this.ctx.fill();
    }
    
    this.ctx.restore();
  }
}

// Instantiate App
window.addEventListener('DOMContentLoaded', () => {
  window.app = new FractalTreeApp();
});
