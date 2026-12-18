
  /* Section2: analytics loader removed for offline clone. */

      let consent = null;
      try { consent = localStorage.getItem('cookieConsent'); } catch (e) { /* private mode */ }
      if (consent === 'accepted') {
          gtag('consent', 'update', {
              'ad_storage': 'granted',
              'analytics_storage': 'granted'
          });
      }
  
;

    // Navbar init
    (function () {
      const toggle = document.getElementById('gn-mobile-menu-toggle');
      const menu = document.getElementById('gn-menu');
      const overlay = document.getElementById('gn-mobile-overlay');
      const navbar = document.querySelector('.gn-navbar');
      if (!toggle || !menu || !overlay) return;
      const close = () => { toggle.setAttribute('aria-expanded', 'false'); toggle.classList.remove('active'); menu.classList.remove('active'); overlay.classList.remove('active'); document.body.style.overflow = ''; };
      toggle.addEventListener('click', () => {
        const exp = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', !exp);
        toggle.classList.toggle('active');
        menu.classList.toggle('active');
        overlay.classList.toggle('active');
        document.body.style.overflow = exp ? '' : 'hidden';
      });
      overlay.addEventListener('click', close);
      menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { if (window.innerWidth <= 768) close(); }));
      window.addEventListener('scroll', () => { navbar.classList.toggle('scrolled', window.scrollY > 10); });
    })();
  
;

    // ============================================================
    // MEAL DATABASE (40 meals)
    // ============================================================
    const MEALS = [
      {
        id: 'B01', type: 'breakfast', comp: 'simple', name: 'Soothing Oatmeal & Boiled Apple',
        cuisines: ['European', 'American', 'Mediterranean'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'heart-safe', 'diabetes-safe'],
        base_kcal: 300, base_p: 10, base_c: 55, base_f: 5,
        ingredients: ['Oats (50g)', 'Apple (1 small, boiled)', 'Water (200ml)', 'Cinnamon (pinch)'],
        prep: 'Boil oats with water. Stir in soft boiled apple pieces. Very gentle on any stomach.'
      },
      {
        id: 'B02', type: 'breakfast', comp: 'advanced', name: 'Mediterranean Shakshuka',
        cuisines: ['Mediterranean', 'European'], restrictions: ['halal', 'vegetarian', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTags: ['acidic', 'spicy'],
        base_kcal: 380, base_p: 22, base_c: 20, base_f: 24,
        ingredients: ['Eggs (3)', 'Tomato Puree (150g)', 'Onion (1 small)', 'Bell Pepper (1/2)', 'Olive Oil (1 tbsp)', 'Cumin & Paprika'],
        prep: 'Sauté onions & peppers, add tomatoes & spices. Simmer 5 min, crack eggs in, cover until set.'
      },
      {
        id: 'B03', type: 'breakfast', comp: 'simple', name: 'Rice Porridge & Egg',
        cuisines: ['Chinese', 'Asian'], restrictions: ['halal', 'no-dairy', 'no-nuts'],
        medicalTips: ['ibs-safe', 'acidity-safe'],
        base_kcal: 320, base_p: 15, base_c: 50, base_f: 6,
        ingredients: ['White Rice (50g dry)', 'Chicken Broth (300ml)', 'Egg (1 boiled)', 'Ginger (1 thin slice)'],
        prep: 'Simmer rice in broth 45 min until broken down. Serve with peeled boiled egg.'
      },
      {
        id: 'B04', type: 'breakfast', comp: 'advanced', name: 'Indian Masala Omelette & Roti',
        cuisines: ['Indian', 'Pakistani'], restrictions: ['halal', 'vegetarian', 'no-dairy', 'no-nuts'],
        medicalTags: ['spicy'],
        base_kcal: 450, base_p: 22, base_c: 40, base_f: 20,
        ingredients: ['Eggs (3)', 'Whole Wheat Roti (1)', 'Onion (1/4)', 'Tomato (1/4)', 'Green Chili', 'Oil (1 tsp)'],
        prep: 'Whisk eggs with veggies & spices. Cook omelette in oil. Serve with warm roti.'
      },
      {
        id: 'B05', type: 'breakfast', comp: 'simple', name: 'Greek Yogurt & Berry Bowl',
        cuisines: ['European', 'Mediterranean'], restrictions: ['halal', 'vegetarian', 'no-gluten'],
        medicalTags: ['heavy-dairy'],
        base_kcal: 280, base_p: 22, base_c: 30, base_f: 5,
        ingredients: ['Greek Yogurt (200g)', 'Mixed Berries (100g)', 'Chia Seeds (1 tsp)'],
        prep: 'Combine in a bowl. Simple and protein-rich.'
      },
      {
        id: 'B06', type: 'breakfast', comp: 'simple', name: 'Scrambled Eggs on Sourdough',
        cuisines: ['European', 'American'], restrictions: ['halal', 'vegetarian', 'no-nuts'],
        medicalTips: ['acidity-safe', 'ibs-safe'],
        base_kcal: 350, base_p: 20, base_c: 30, base_f: 15,
        ingredients: ['Eggs (2)', 'Sourdough Bread (2 slices)', 'Butter (1 tsp)', 'Salt (pinch)'],
        prep: 'Soft scramble eggs in butter. Serve on toasted sourdough.'
      },
      {
        id: 'B07', type: 'breakfast', comp: 'advanced', name: 'Japanese Salmon Breakfast',
        cuisines: ['Asian'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['heart-safe', 'acidity-safe'],
        base_kcal: 400, base_p: 30, base_c: 40, base_f: 12,
        ingredients: ['Salmon Fillet (100g)', 'White Rice (75g dry)', 'Miso Soup (1 pkt)', 'Steamed Spinach (50g)'],
        prep: 'Grill salmon lightly. Serve with steamed rice, hot miso, and soft spinach.'
      },
      {
        id: 'B08', type: 'breakfast', comp: 'simple', name: 'Banana Peanut Butter Toast',
        cuisines: ['American', 'European'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy'],
        medicalTips: ['acidity-safe'],
        base_kcal: 380, base_p: 12, base_c: 48, base_f: 16,
        ingredients: ['Whole Wheat Bread (2 slices)', 'Banana (1 medium)', 'Peanut Butter (1 tbsp)'],
        prep: 'Toast bread, spread peanut butter, top with sliced banana.'
      },
      {
        id: 'B09', type: 'breakfast', comp: 'simple', name: 'Smoothie Bowl (Tropical)',
        cuisines: ['American', 'European', 'Mediterranean'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-gluten'],
        medicalTips: ['heart-safe'],
        base_kcal: 320, base_p: 8, base_c: 60, base_f: 6,
        ingredients: ['Frozen Mango (100g)', 'Banana (1/2)', 'Oat Milk (100ml)', 'Granola (30g)', 'Chia Seeds (1 tsp)'],
        prep: 'Blend mango and banana with oat milk. Pour into bowl, top with granola and chia.'
      },
      {
        id: 'B10', type: 'breakfast', comp: 'simple', name: 'Overnight Oats with Berries',
        cuisines: ['European', 'American', 'Mediterranean'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-gluten'],
        medicalTips: ['heart-safe', 'diabetes-safe'],
        base_kcal: 340, base_p: 14, base_c: 52, base_f: 9,
        ingredients: ['Rolled Oats (60g)', 'Almond Milk (200ml)', 'Mixed Berries (80g)', 'Chia Seeds (1 tsp)', 'Honey (1 tsp)'],
        prep: 'Mix oats with milk and chia, refrigerate overnight. Top with berries in the morning.'
      },
      // LUNCHES
      {
        id: 'L01', type: 'lunch', comp: 'simple', name: 'Steamed Chicken & White Rice',
        cuisines: ['European', 'American', 'Asian', 'Indian', 'Pakistani'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'diabetes-safe', 'heart-safe'],
        base_kcal: 420, base_p: 45, base_c: 45, base_f: 5,
        ingredients: ['Chicken Breast (150g)', 'White Rice (75g dry)', 'Zucchini (100g steamed)', 'Salt (pinch)'],
        prep: 'Steam chicken and zucchini until very soft. Serve with plain white rice.'
      },
      {
        id: 'L02', type: 'lunch', comp: 'advanced', name: 'Chicken Biryani',
        cuisines: ['Indian', 'Pakistani'], restrictions: ['halal', 'no-nuts', 'no-gluten'],
        medicalTags: ['spicy'],
        base_kcal: 600, base_p: 40, base_c: 70, base_f: 18,
        ingredients: ['Basmati Rice (75g dry)', 'Chicken Thigh (150g)', 'Biryani Masala', 'Onion (1/2)', 'Yogurt (1 tbsp)', 'Oil (1 tbsp)'],
        prep: 'Marinate chicken with yogurt and spices. Layer with parboiled rice and steam until fragrant.'
      },
      {
        id: 'L03', type: 'lunch', comp: 'simple', name: 'Tuna & Bean Salad',
        cuisines: ['Mediterranean', 'European'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTags: ['raw-veg'],
        base_kcal: 480, base_p: 38, base_c: 35, base_f: 18,
        ingredients: ['Canned Tuna (100g)', 'White Beans (80g)', 'Red Onion (1/4)', 'Cucumber (50g)', 'Olive Oil (1 tbsp)', 'Lemon'],
        prep: 'Drain tuna and beans. Mix with vegetables, oil, and lemon juice.'
      },
      {
        id: 'L04', type: 'lunch', comp: 'simple', name: 'Gentle Daal & Rice',
        cuisines: ['Indian', 'Pakistani', 'Mediterranean'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['acidity-safe', 'heart-safe'], medicalTags: ['high-fodmap'],
        base_kcal: 400, base_p: 20, base_c: 60, base_f: 5,
        ingredients: ['Red Lentils (60g dry)', 'Turmeric (1/2 tsp)', 'Cumin (1/2 tsp)', 'Carrot (50g)', 'White Rice (50g dry)'],
        prep: 'Boil lentils and carrots with gentle spices until mushy. Serve over rice.'
      },
      {
        id: 'L05', type: 'lunch', comp: 'advanced', name: 'Tofu & Veggie Stir-Fry',
        cuisines: ['Asian'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'heart-safe'],
        base_kcal: 450, base_p: 24, base_c: 50, base_f: 16,
        ingredients: ['Firm Tofu (150g)', 'Carrots (100g sliced)', 'Bok Choy (100g)', 'Soy Sauce (1 tbsp)', 'Sesame Oil (1 tsp)', 'Rice (50g)'],
        prep: 'Fry tofu, add veggies until soft. Toss in gentle sauce. Serve with rice.'
      },
      {
        id: 'L06', type: 'lunch', comp: 'simple', name: 'Mediterranean Chicken Wrap',
        cuisines: ['Mediterranean', 'European', 'American'], restrictions: ['halal', 'no-dairy', 'no-nuts'],
        medicalTips: ['acidity-safe'],
        base_kcal: 480, base_p: 35, base_c: 45, base_f: 16,
        ingredients: ['Grilled Chicken (120g)', 'Whole Wheat Tortilla (1)', 'Lettuce (50g)', 'Hummus (2 tbsp)', 'Cucumber (50g)'],
        prep: 'Spread hummus on tortilla. Add sliced chicken, lettuce, cucumber. Roll up.'
      },
      {
        id: 'L07', type: 'lunch', comp: 'advanced', name: 'Pakistani Chicken Karahi',
        cuisines: ['Pakistani', 'Indian'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTags: ['spicy'],
        base_kcal: 520, base_p: 42, base_c: 15, base_f: 32,
        ingredients: ['Chicken (200g)', 'Tomatoes (150g)', 'Ginger-Garlic Paste', 'Green Chilies', 'Oil (2 tbsp)'],
        prep: 'Cook chicken with tomatoes, ginger-garlic, and green chilies in oil until tender.'
      },
      {
        id: 'L08', type: 'lunch', comp: 'simple', name: 'Egg Fried Rice',
        cuisines: ['Asian'], restrictions: ['halal', 'no-dairy', 'no-nuts'],
        medicalTags: ['fried'],
        base_kcal: 450, base_p: 18, base_c: 60, base_f: 14,
        ingredients: ['Cooked Rice (150g)', 'Eggs (2)', 'Frozen Peas & Corn (80g)', 'Soy Sauce (1 tbsp)', 'Sesame Oil (1 tsp)'],
        prep: 'Scramble eggs, push aside. Stir-fry rice with vegetables and soy sauce on high heat.'
      },
      {
        id: 'L09', type: 'lunch', comp: 'advanced', name: 'Mediterranean Grilled Fish Plate',
        cuisines: ['Mediterranean', 'European'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['heart-safe', 'ibs-safe'],
        base_kcal: 420, base_p: 42, base_c: 20, base_f: 18,
        ingredients: ['White Fish (180g)', 'Roasted Vegetables (150g)', 'Olive Oil (1 tbsp)', 'Lemon Juice', 'Mixed Herbs'],
        prep: 'Season fish with herbs, grill or bake. Serve with roasted zucchini, bell peppers.'
      },
      {
        id: 'L10', type: 'lunch', comp: 'simple', name: 'Grilled Chicken & Quinoa Bowl',
        cuisines: ['Mediterranean', 'American', 'European'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['heart-safe', 'diabetes-safe'],
        base_kcal: 460, base_p: 42, base_c: 42, base_f: 12,
        ingredients: ['Chicken Breast (150g)', 'Quinoa (60g dry)', 'Cherry Tomatoes (80g)', 'Olive Oil (1 tsp)', 'Lemon Juice'],
        prep: 'Grill chicken. Cook quinoa. Serve together with halved tomatoes and lemon-oil dressing.'
      },
      // DINNERS
      {
        id: 'D01', type: 'dinner', comp: 'advanced', name: 'Bone Broth Beef Stew',
        cuisines: ['European', 'American'], restrictions: ['no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe'],
        base_kcal: 500, base_p: 40, base_c: 35, base_f: 18,
        ingredients: ['Lean Beef (150g)', 'Bone Broth (300ml)', 'Potatoes (150g peeled)', 'Carrots (100g boiled)'],
        prep: 'Slow cook beef, potatoes, and carrots in bone broth until extremely tender.'
      },
      {
        id: 'D02', type: 'dinner', comp: 'advanced', name: 'Palak Paneer & Roti',
        cuisines: ['Indian', 'Pakistani'], restrictions: ['halal', 'vegetarian', 'no-nuts'],
        medicalTags: ['heavy-dairy', 'spicy', 'high-sat-fat'],
        base_kcal: 550, base_p: 25, base_c: 45, base_f: 30,
        ingredients: ['Paneer (100g)', 'Spinach (200g pureed)', 'Whole Wheat Roti (2)', 'Onion/Tomato Paste', 'Cream (1 tbsp)'],
        prep: 'Cook onion-tomato base, add spinach puree, cream, spices. Simmer with paneer.'
      },
      {
        id: 'D03', type: 'dinner', comp: 'simple', name: 'Baked White Fish & Vegetables',
        cuisines: ['Mediterranean', 'European'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['heart-safe', 'ibs-safe'],
        base_kcal: 400, base_p: 45, base_c: 15, base_f: 15,
        ingredients: ['White Fish Fillet (200g)', 'Zucchini (150g peeled)', 'Olive Oil (1 tbsp)', 'Thyme & Salt'],
        prep: 'Bake fish in foil with oil and zucchini at 200°C for 15 min.'
      },
      {
        id: 'D04', type: 'dinner', comp: 'simple', name: 'Sweet Potato & Turkey Mash',
        cuisines: ['American', 'European'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe'],
        base_kcal: 480, base_p: 40, base_c: 55, base_f: 12,
        ingredients: ['Ground Turkey (150g)', 'Sweet Potato (200g)', 'Olive Oil (1 tsp)', 'Salt & Herbs'],
        prep: 'Boil and mash sweet potato. Pan-cook turkey with mild herbs. Combine.'
      },
      {
        id: 'D05', type: 'dinner', comp: 'advanced', name: 'Chicken Tikka Masala',
        cuisines: ['Indian', 'Pakistani'], restrictions: ['halal', 'no-nuts'],
        medicalTags: ['spicy', 'heavy-dairy'],
        base_kcal: 580, base_p: 40, base_c: 45, base_f: 24,
        ingredients: ['Chicken Breast (180g)', 'Tomato Sauce (150g)', 'Yogurt (2 tbsp)', 'Naan (1 small)', 'Garam Masala'],
        prep: 'Grill marinated chicken. Simmer in rich tomato-cream sauce with spices. Serve with naan.'
      },
      {
        id: 'D06', type: 'dinner', comp: 'advanced', name: 'Japanese Teriyaki Salmon',
        cuisines: ['Asian'], restrictions: ['halal', 'no-dairy', 'no-nuts'],
        medicalTips: ['heart-safe'],
        base_kcal: 520, base_p: 38, base_c: 50, base_f: 18,
        ingredients: ['Salmon Fillet (150g)', 'Teriyaki Sauce (2 tbsp)', 'Jasmine Rice (75g dry)', 'Steamed Broccoli (100g)'],
        prep: 'Pan-sear salmon, glaze with teriyaki. Serve over rice with steamed broccoli.'
      },
      {
        id: 'D07', type: 'dinner', comp: 'simple', name: 'Boiled Chicken & Mashed Potato',
        cuisines: ['European', 'American', 'Asian'], restrictions: ['halal', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'heart-safe'],
        base_kcal: 430, base_p: 40, base_c: 45, base_f: 8,
        ingredients: ['Chicken Breast (150g boiled)', 'Potatoes (200g mashed)', 'Salt (pinch)', 'Olive Oil (1 tsp)'],
        prep: 'Boil chicken until fully cooked. Mash potatoes with a touch of oil. Very gentle.'
      },
      {
        id: 'D08', type: 'dinner', comp: 'advanced', name: 'Pakistani Daal Chawal',
        cuisines: ['Pakistani', 'Indian'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['acidity-safe', 'heart-safe'], medicalTags: ['high-fodmap'],
        base_kcal: 420, base_p: 18, base_c: 68, base_f: 8,
        ingredients: ['Masoor Daal (80g dry)', 'Basmati Rice (80g dry)', 'Onion (1/2)', 'Tomato (1)', 'Turmeric', 'Cumin'],
        prep: 'Cook daal with onion, tomato, and mild spices. Serve over steamed basmati rice.'
      },
      {
        id: 'D09', type: 'dinner', comp: 'simple', name: 'Veggie Pasta',
        cuisines: ['European', 'Mediterranean', 'American'], restrictions: ['halal', 'vegetarian', 'no-nuts'],
        medicalTips: ['acidity-safe'], medicalTags: ['refined-carbs'],
        base_kcal: 500, base_p: 16, base_c: 75, base_f: 14,
        ingredients: ['Whole Wheat Pasta (80g dry)', 'Olive Oil (1 tbsp)', 'Garlic (2 cloves)', 'Broccoli (100g)', 'Parmesan (15g)'],
        prep: 'Cook pasta. Sauté garlic and broccoli in oil. Toss with pasta and parmesan.'
      },
      {
        id: 'D10', type: 'dinner', comp: 'advanced', name: 'Vietnamese Pho (Beef)',
        cuisines: ['Asian'], restrictions: ['no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe'],
        base_kcal: 480, base_p: 40, base_c: 65, base_f: 8,
        ingredients: ['Beef Sirloin (150g thin)', 'Rice Noodles (75g dry)', 'Beef Broth (500ml)', 'Star Anise', 'Coriander'],
        prep: 'Simmer clear broth with spices. Pour boiling broth over noodles and raw beef to cook.'
      },
      // SNACKS
      {
        id: 'S01', type: 'snack', comp: 'simple', name: 'Rice Cakes & Banana',
        cuisines: ['European', 'American', 'Asian', 'Indian', 'Pakistani', 'Mediterranean'],
        restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'diabetes-safe'],
        base_kcal: 180, base_p: 3, base_c: 40, base_f: 1,
        ingredients: ['Plain Rice Cakes (2)', 'Ripe Banana (1 medium)'],
        prep: 'Slice banana over rice cakes. Very gentle on stomach.'
      },
      {
        id: 'S02', type: 'snack', comp: 'simple', name: 'Handful of Almonds',
        cuisines: ['European', 'American', 'Mediterranean'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-gluten'],
        medicalTips: ['heart-safe'],
        base_kcal: 170, base_p: 6, base_c: 6, base_f: 15,
        ingredients: ['Raw Almonds (30g)'],
        prep: 'Eat raw or lightly toasted.'
      },
      {
        id: 'S03', type: 'snack', comp: 'simple', name: 'Chamomile Tea & Melon',
        cuisines: ['European', 'American', 'Asian', 'Indian', 'Pakistani', 'Mediterranean'],
        restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe'],
        base_kcal: 80, base_p: 1, base_c: 20, base_f: 0,
        ingredients: ['Chamomile Tea (1 cup)', 'Cantaloupe/Melon (150g)'],
        prep: 'Brew warm tea. Eat soft, hydrating melon.'
      },
      {
        id: 'S04', type: 'snack', comp: 'simple', name: 'Boiled Egg Whites',
        cuisines: ['European', 'American', 'Asian', 'Indian', 'Pakistani', 'Mediterranean'],
        restrictions: ['halal', 'vegetarian', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'heart-safe', 'diabetes-safe'],
        base_kcal: 100, base_p: 20, base_c: 2, base_f: 0,
        ingredients: ['Boiled Egg Whites (from 3 eggs)', 'Salt (pinch)'],
        prep: 'Boil eggs hard, remove yolks. Pure lean protein.'
      },
      {
        id: 'S05', type: 'snack', comp: 'simple', name: 'Apple & Peanut Butter',
        cuisines: ['American', 'European'], restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-gluten'],
        medicalTips: ['heart-safe'],
        base_kcal: 250, base_p: 8, base_c: 25, base_f: 16,
        ingredients: ['Apple (1 medium)', 'Peanut Butter (2 tbsp)'],
        prep: 'Slice apple and dip in peanut butter.'
      },
      {
        id: 'S06', type: 'snack', comp: 'simple', name: 'Protein Shake',
        cuisines: ['European', 'American', 'Asian', 'Indian', 'Pakistani', 'Mediterranean'],
        restrictions: ['halal', 'vegetarian', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe'],
        base_kcal: 130, base_p: 25, base_c: 4, base_f: 1,
        ingredients: ['Whey Protein Powder (1 scoop)', 'Water (250ml)'],
        prep: 'Shake in a bottle or blender. Fast pure protein.'
      },
      {
        id: 'S07', type: 'snack', comp: 'simple', name: 'Cucumber & Hummus',
        cuisines: ['Mediterranean', 'European', 'American'],
        restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTips: ['ibs-safe', 'acidity-safe', 'heart-safe', 'diabetes-safe'],
        base_kcal: 150, base_p: 6, base_c: 14, base_f: 8,
        ingredients: ['Cucumber (100g sliced)', 'Hummus (3 tbsp)'],
        prep: 'Dip cucumber slices in hummus. Simple and stomach-friendly.'
      },
      {
        id: 'S08', type: 'snack', comp: 'simple', name: 'Yogurt & Honey',
        cuisines: ['European', 'Mediterranean', 'Indian', 'Pakistani'],
        restrictions: ['halal', 'vegetarian', 'no-nuts', 'no-gluten'],
        medicalTags: ['heavy-dairy'],
        base_kcal: 160, base_p: 10, base_c: 25, base_f: 3,
        ingredients: ['Natural Yogurt (150g)', 'Honey (1 tsp)'],
        prep: 'Drizzle honey over yogurt.'
      },
      {
        id: 'S09', type: 'snack', comp: 'simple', name: 'Dates & Walnuts',
        cuisines: ['Indian', 'Pakistani', 'Mediterranean', 'European'],
        restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-gluten'],
        medicalTips: ['heart-safe'], medicalTags: ['high-sugar'],
        base_kcal: 200, base_p: 4, base_c: 35, base_f: 8,
        ingredients: ['Medjool Dates (3)', 'Walnuts (15g)'],
        prep: 'Stuff each date with a walnut piece. Traditional energy snack.'
      },
      {
        id: 'S10', type: 'snack', comp: 'simple', name: 'Roasted Chickpeas',
        cuisines: ['Indian', 'Pakistani', 'Mediterranean'],
        restrictions: ['halal', 'vegetarian', 'vegan', 'no-dairy', 'no-nuts', 'no-gluten'],
        medicalTags: ['spicy', 'high-fodmap'],
        base_kcal: 220, base_p: 10, base_c: 35, base_f: 6,
        ingredients: ['Canned Chickpeas (100g)', 'Olive Oil (1 tsp)', 'Chili & Chaat Masala'],
        prep: 'Drain chickpeas. Toss with oil and spices, roast at 200°C for 20 min.'
      }
    ];

    const MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack1: 'Morning Snack', snack2: 'Afternoon Snack', snack3: 'Evening Snack' };

    let isImperial = false;
    let activeJsonPlan = null;
    let currentDay = 1;
    let waterFilled = 0;
    let totalGlasses = 8;

    function toggleUnits() {
      isImperial = !isImperial;
      const btn = document.getElementById('unitToggle');
      const m = document.getElementById('metric-grp');
      const i = document.getElementById('imperial-grp');
      if (isImperial) {
        btn.textContent = 'Switch to Metric';
        m.style.display = 'none'; i.style.display = 'block';
        const kg = parseFloat(document.getElementById('weight_kg').value) || 70;
        const cm = parseFloat(document.getElementById('height_cm').value) || 175;
        document.getElementById('weight_lb').value = Math.round(kg * 2.20462);
        const totalIn = Math.round(cm / 2.54);
        document.getElementById('height_ft').value = Math.floor(totalIn / 12);
        document.getElementById('height_in').value = totalIn % 12;
      } else {
        btn.textContent = 'Switch to Imperial';
        i.style.display = 'none'; m.style.display = 'block';
        const lb = parseFloat(document.getElementById('weight_lb').value) || 154;
        const ft = parseFloat(document.getElementById('height_ft').value) || 5;
        const ins = parseFloat(document.getElementById('height_in').value) || 9;
        document.getElementById('weight_kg').value = (lb / 2.20462).toFixed(1);
        document.getElementById('height_cm').value = Math.round(((ft * 12) + ins) * 2.54);
      }
    }

    document.querySelectorAll('.chip').forEach(c => {
      c.addEventListener('click', function () {
        this.classList.toggle('active');
        if (this.closest('#c-restrictions')) this.classList.toggle('active-accent');
      });
    });
    function getChips(id) { return [...document.querySelectorAll(`#${id} .chip.active`)].map(c => c.dataset.v); }

    function computeTDEE(profile) {
      let wKg, hCm;
      if (isImperial) {
        wKg = (parseFloat(profile.weight_lb) || 154) / 2.20462;
        const ft = parseFloat(profile.height_ft) || 5;
        const ins = parseFloat(profile.height_in) || 9;
        hCm = ((ft * 12) + ins) * 2.54;
      } else {
        wKg = parseFloat(profile.weight_kg) || 70;
        hCm = parseFloat(profile.height_cm) || 175;
      }
      const age = parseInt(profile.age) || 25;
      const bmr = window.GTFormula.mifflin(profile.gender, wKg, hCm, age);
      const mult = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 }[profile.activity] || 1.55;
      const tdee = Math.round(bmr * mult);
      const waterL = (wKg * 0.033).toFixed(1);
      return { tdee, waterL, wKg };
    }

    function runGenerate() {
      const btn = document.getElementById('btn-generate');
      btn.innerHTML = '<i class="fas fa-spinner spin" aria-hidden="true"></i> Building Plan...';
      btn.disabled = true;
      setTimeout(() => {
        try {
          const profile = {
            gender: document.getElementById('gender').value,
            age: document.getElementById('age').value,
            weight_kg: document.getElementById('weight_kg').value,
            height_cm: document.getElementById('height_cm').value,
            weight_lb: document.getElementById('weight_lb').value,
            height_ft: document.getElementById('height_ft').value,
            height_in: document.getElementById('height_in').value,
            activity: document.getElementById('activity').value,
            goal: document.getElementById('goal').value,
            macroTweak: document.getElementById('macroTweak').value,
            customCalories: parseInt(document.getElementById('customCalories').value) || 0,
            duration: parseInt(document.getElementById('duration').value) || 7,
            mealsPerDay: parseInt(document.getElementById('mealsPerDay').value) || 5,
            healthCondition: document.getElementById('healthCondition').value,
            pantry: document.getElementById('pantry').value,
            cuisines: getChips('c-cuisines'),
            restrictions: getChips('c-restrictions')
          };
          const { tdee, waterL, wKg } = computeTDEE(profile);
          let kcal = tdee;
          if (profile.goal === 'weight-loss') kcal = Math.round(tdee * 0.82);
          else if (profile.goal === 'muscle-gain') kcal = Math.round(tdee * 1.12);
          if (profile.customCalories > 0) kcal = profile.customCalories;
          let p_pct = 0.30, c_pct = 0.45, f_pct = 0.25;
          if (profile.macroTweak === 'high-protein') { p_pct = 0.40; c_pct = 0.35; f_pct = 0.25; }
          else if (profile.macroTweak === 'low-carb') { p_pct = 0.35; c_pct = 0.20; f_pct = 0.45; }
          const macros = { p: Math.round((kcal * p_pct) / 4), c: Math.round((kcal * c_pct) / 4), f: Math.round((kcal * f_pct) / 9) };
          const slots = profile.mealsPerDay;
          const structure = ['breakfast', 'lunch', 'dinner'];
          if (slots >= 4) structure.push('snack1');
          if (slots >= 5) structure.push('snack2');
          if (slots >= 6) structure.push('snack3');
          const mw = slots === 3 ? { breakfast: .28, lunch: .37, dinner: .35 }
            : slots === 4 ? { breakfast: .25, lunch: .30, dinner: .30, snack1: .15 }
              : slots === 5 ? { breakfast: .25, lunch: .25, dinner: .30, snack1: .10, snack2: .10 }
                : { breakfast: .20, lunch: .25, dinner: .25, snack1: .10, snack2: .10, snack3: .10 };
          const exTags = new Set();
          if (profile.healthCondition === 'ibs') { exTags.add('spicy'); exTags.add('heavy-dairy'); exTags.add('high-fodmap'); exTags.add('raw-veg'); }
          if (profile.healthCondition === 'acidity') { exTags.add('acidic'); exTags.add('spicy'); exTags.add('fried'); }
          if (profile.healthCondition === 'diabetes') { exTags.add('refined-carbs'); exTags.add('high-sugar'); }
          if (profile.healthCondition === 'heart') { exTags.add('high-sat-fat'); exTags.add('fried'); }
          /* Fix #8 (fallback path; diet-engine.js is the live engine):
             selected cuisines filter the pool, including meals whose name
             claims another cuisine (e.g. Pakistani-named, Indian-tagged). */
          const nameCuisines = [['pakistani', ['Pakistani']], ['indian', ['Indian']], ['mediterranean', ['Mediterranean']], ['chinese', ['Chinese']], ['japanese', ['Asian']], ['vietnamese', ['Asian']], ['american', ['American']], ['european', ['European']], ['asian', ['Asian']], ['desi', ['Indian', 'Pakistani']]];
          const cuisineMatch = m => {
            if (!profile.cuisines.length) return true;
            if (!m.cuisines.some(c => profile.cuisines.includes(c))) return false;
            const name = ' ' + m.name.toLowerCase() + ' ';
            return !nameCuisines.some(([word, cs]) => name.includes(' ' + word + ' ') && !cs.some(c => profile.cuisines.includes(c)));
          };
          const filterDB = (type, ignoreCuisine) => MEALS.filter(m => {
            const isType = type.startsWith('snack') ? m.type === 'snack' : m.type === type;
            const hasCuisine = ignoreCuisine || cuisineMatch(m);
            const passR = !profile.restrictions.length || profile.restrictions.every(r => m.restrictions.includes(r));
            let passM = true;
            if (m.medicalTags) m.medicalTags.forEach(t => { if (exTags.has(t)) passM = false; });
            return isType && hasCuisine && passR && passM;
          });
          const pools = { breakfast: filterDB('breakfast'), lunch: filterDB('lunch'), dinner: filterDB('dinner'), snack: filterDB('snack') };
          const hardPools = { breakfast: filterDB('breakfast', true), lunch: filterDB('lunch', true), dinner: filterDB('dinner', true), snack: filterDB('snack', true) };
          const fallbackTypes = [];
          Object.keys(pools).forEach(k => { if (!pools[k].length) { fallbackTypes.push(k); pools[k] = hardPools[k].length ? hardPools[k] : MEALS.filter(m => m.type === (k === 'snack' ? 'snack' : k)); } });
          const getRand = (arr, num) => [...arr].sort(() => 0.5 - Math.random()).slice(0, Math.min(arr.length, Math.max(1, num)));
          const scaleIng = (s, m) => s.replace(/(\d+(\.\d+)?)(g|ml| tsp| tbsp| scoop| pkt| slice| cup| large| small| medium)/g, (match, n, d, u) => { const v = Math.round(parseFloat(n) * m); return (v === 0 ? 1 : v) + u; });
          const scaleMeal = (m, tKcal) => {
            const multi = tKcal / m.base_kcal;
            return { id: m.id, name: m.name, comp: m.comp, macros: { kcal: Math.round(tKcal), p: Math.round(m.base_p * multi), c: Math.round(m.base_c * multi), f: Math.round(m.base_f * multi) }, ingredients: m.ingredients.map(i => scaleIng(i, multi)), prep: m.prep, tags: m.restrictions, medicalTips: m.medicalTips || null };
          };
          const fullPools = { breakfast: MEALS.filter(m => m.type === 'breakfast'), lunch: MEALS.filter(m => m.type === 'lunch'), dinner: MEALS.filter(m => m.type === 'dinner'), snack: MEALS.filter(m => m.type === 'snack') };
          const allIng = [];
          const days = [];
          for (let d = 1; d <= profile.duration; d++) {
            const dayMeals = [];
            const usedToday = new Set();
            structure.forEach(slotKey => {
              const tKcal = kcal * mw[slotKey];
              const pool = slotKey.startsWith('snack') ? pools.snack : pools[slotKey] || pools.snack;
              const typeKey = slotKey.startsWith('snack') ? 'snack' : slotKey;
              const fallbackPool = fullPools[typeKey] || fullPools.snack;
              /* Fix #8: never serve the same meal twice in one day; only
                 fall back to another cuisine (still passing restrictions)
                 when the chosen-cuisine pool is exhausted for today. */
              let avail = pool.filter(m => !usedToday.has(m.id));
              if (!avail.length && profile.cuisines.length) avail = (hardPools[typeKey] || []).filter(m => !usedToday.has(m.id));
              if (!avail.length) avail = pool.length ? pool : fallbackPool;
              const chosen = getRand(avail, 1)[0];
              usedToday.add(chosen.id);
              const sel = scaleMeal(chosen, tKcal);
              /* Swap options stay inside the cuisine-filtered pool. */
              const altMeals = getRand(pool.filter(m => m.id !== chosen.id), 3).map(m => scaleMeal(m, tKcal));
              dayMeals.push({ slot: slotKey, label: MEAL_LABELS[slotKey] || slotKey, selected: sel, alternatives: altMeals });
              allIng.push(...sel.ingredients);
            });
            const dayIds = new Set(dayMeals.map(m => m.selected.id));
            dayMeals.forEach(m => { m.alternatives = m.alternatives.filter(a => !dayIds.has(a.id)); });
            days.push({ day: d, meals: dayMeals });
          }
          const pItems = (profile.pantry || '').split(',').map(s => s.trim().toLowerCase()).filter(s => s);
          const grocery = buildGrocery(allIng, pItems);
          activeJsonPlan = { summary: { duration: profile.duration, tdee, dailyKcal: kcal, water: waterL, macros, filterFallback: fallbackTypes }, days, grocery };
          currentDay = 1;
          totalGlasses = Math.round(parseFloat(waterL) * 4) || 8;
          waterFilled = 0;
          renderDashboard();
          renderDayNav(profile.duration);
          renderDay();
          const notice = document.getElementById('filter-notice');
          if (notice) {
            if (fallbackTypes.length) {
              const labels = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };
              notice.textContent = 'No meals match your filters for: ' + fallbackTypes.map(k => labels[k] || k).join(', ') + ' \u2014 showing all meals for this slot.';
              notice.style.display = 'block';
            } else { notice.textContent = ''; notice.style.display = 'none'; }
          }
          renderGrocery();
          renderWaterTracker();
          document.getElementById('empty-dash').style.display = 'none';
          document.getElementById('active-dash').style.display = 'block';
          document.getElementById('main-tabs').classList.add('show');
          document.getElementById('sum-bar').classList.add('show');
          document.getElementById('water-tracker').classList.add('show');
          switchView('plan');
        } catch (err) {
          console.error(err); alert('Error: Please ensure all fields are valid numbers.');
        } finally {
          btn.innerHTML = '<i class="fas fa-magic" aria-hidden="true"></i> Generate Meal Plan'; btn.disabled = false;
        }
      }, 600);
    }

    function buildGrocery(arr, pantry) {
      const cats = {
        'Produce': ['onion', 'tomato', 'spinach', 'potato', 'carrot', 'broccoli', 'pepper', 'avocado', 'garlic', 'ginger', 'lemon', 'apple', 'berry', 'cucumber', 'melon', 'banana', 'mango', 'dates', 'peas', 'corn', 'zucchini'],
        'Proteins & Dairy': ['chicken', 'beef', 'turkey', 'fish', 'salmon', 'tuna', 'egg', 'yogurt', 'cheese', 'paneer', 'tofu', 'milk', 'cream', 'butter'],
        'Grains & Carbs': ['rice', 'oat', 'roti', 'bread', 'sourdough', 'quinoa', 'noodle', 'pasta', 'lentil', 'beans', 'chickpeas', 'tortilla', 'naan', 'flour', 'granola'],
        'Pantry & Spices': ['oil', 'sauce', 'honey', 'ghee', 'almond', 'walnut', 'peanut', 'masala', 'cumin', 'salt', 'soy', 'hummus', 'chia', 'protein', 'tea', 'sugar']
      };
      const out = {}; Object.keys(cats).forEach(k => out[k] = []);
      const unique = [...new Set(arr.map(s => s.trim()))];
      unique.forEach(item => {
        const low = item.toLowerCase();
        if (pantry.some(p => low.includes(p))) return;
        let cat = 'Other';
        for (const [c, kws] of Object.entries(cats)) { if (kws.some(kw => low.includes(kw))) { cat = c; break; } }
        if (!out[cat]) out[cat] = [];
        const clean = item.split('(')[0].trim();
        if (!out[cat].includes(clean)) out[cat].push(clean);
      });
      return out;
    }

    function renderDashboard() {
      const s = activeJsonPlan.summary;
      document.getElementById('sb-days').textContent = s.duration;
      document.getElementById('sb-tdee').textContent = s.tdee;
      document.getElementById('sb-target').textContent = s.dailyKcal;
      document.getElementById('sb-protein').textContent = s.macros.p + 'g';
      document.getElementById('sb-water').textContent = s.water + 'L';
    }

    function renderDayNav(days) {
      const nav = document.getElementById('day-nav');
      nav.classList.add('show');
      let html = '';
      for (let i = 1; i <= days; i++) html += `<button class="day-btn ${i === 1 ? 'active' : ''}" onclick="setDay(${i})">Day ${i}</button>`;
      nav.innerHTML = html;
    }

    function setDay(d) {
      currentDay = d;
      document.querySelectorAll('.day-btn').forEach((b, i) => b.classList.toggle('active', i + 1 === d));
      renderDay();
    }

    function renderDay() {
      const dayData = activeJsonPlan.days.find(d => d.day === currentDay);
      if (!dayData) return;
      const icons = { breakfast: 'fa-sun', lunch: 'fa-utensils', dinner: 'fa-moon', snack1: 'fa-apple-alt', snack2: 'fa-seedling', snack3: 'fa-cloud-moon' };
      let html = '';
      dayData.meals.forEach((mObj, mIdx) => {
        const s = mObj.selected;
        const alts = mObj.alternatives;
        let swapHtml = alts.length ? alts.map((a, aIdx) => `<div class="swap-option" onclick="execSwap(${currentDay},${mIdx},${aIdx})"><div><div class="so-name">${a.name}</div><div class="so-meta">${a.macros.kcal} kcal | P:${a.macros.p}g C:${a.macros.c}g F:${a.macros.f}g</div></div><i class="fas fa-exchange-alt" style="color:var(--primary);opacity:.5" aria-hidden="true"></i></div>`).join('')
          : '<p style="font-size:.8rem;color:#999">No alternatives matching these filters.</p>';
        const medHtml = s.medicalTips ? s.medicalTips.map(t => `<span class="tag med"><i class="fas fa-plus-square" aria-hidden="true"></i> ${t.replace('-safe', ' Friendly')}</span>`).join('') : '';
        html += `<div class="meal-card">
      <div class="meal-hdr">
        <div class="meal-slot"><i class="fas ${icons[mObj.slot] || 'fa-utensils'}" aria-hidden="true"></i> ${mObj.label}</div>
      </div>
      <div class="meal-body">
        <div class="meal-info">
          <div class="meal-name">${s.name}</div>
          <div class="meal-tags">
            <span class="tag comp">${s.comp === 'simple' ? '⚡ Easy Prep' : '🍳 Cooking Required'}</span>
            ${medHtml}
          </div>
          <div class="macros-row">
            <div class="m-pill">${s.macros.kcal} <span>kcal</span></div>
            <div class="m-pill">${s.macros.p}g <span>Protein</span></div>
            <div class="m-pill">${s.macros.c}g <span>Carbs</span></div>
            <div class="m-pill">${s.macros.f}g <span>Fat</span></div>
          </div>
          <div class="meal-ing"><strong>Ingredients:</strong> ${s.ingredients.join(', ')}</div>
          <div class="meal-prep"><strong>Directions:</strong> ${s.prep}</div>
        </div>
        <button class="btn-swap" onclick="toggleSwap(this)"><i class="fas fa-random" aria-hidden="true"></i> Swap</button>
      </div>
      <div class="swap-area">
        <div class="swap-title">Alternative Options</div>
        ${swapHtml}
      </div>
    </div>`;
      });
      const totals = dayData.meals.reduce((t, mObj) => { t.kcal += mObj.selected.macros.kcal; t.p += mObj.selected.macros.p; t.c += mObj.selected.macros.c; t.f += mObj.selected.macros.f; return t; }, { kcal: 0, p: 0, c: 0, f: 0 });
      const targets = activeJsonPlan.summary.macros;
      const targetKcal = activeJsonPlan.summary.dailyKcal;
      html += `<div class="meal-card"><div class="meal-body"><div class="meal-info"><div class="meal-name">Day ${currentDay} Totals \u2014 Actual vs Target</div><div class="macros-row"><div class="m-pill">${totals.kcal} <span>kcal (target ${targetKcal})</span></div><div class="m-pill">${totals.p}g <span>Protein (target ${targets.p}g)</span></div><div class="m-pill">${totals.c}g <span>Carbs (target ${targets.c}g)</span></div><div class="m-pill">${totals.f}g <span>Fat (target ${targets.f}g)</span></div></div></div></div></div>`;
      document.getElementById('meals-container').innerHTML = html;
    }

    function toggleSwap(btn) {
      const area = btn.closest('.meal-card').querySelector('.swap-area');
      const vis = area.style.display === 'block';
      area.style.display = vis ? 'none' : 'block';
      btn.innerHTML = vis ? '<i class="fas fa-random" aria-hidden="true"></i> Swap' : '<i class="fas fa-times" aria-hidden="true"></i> Cancel';
    }

    function execSwap(dayIdx, mealIdx, altIdx) {
      const day = activeJsonPlan.days.find(d => d.day === dayIdx);
      const mObj = day.meals[mealIdx];
      const swappedIn = mObj.alternatives[altIdx];
      mObj.alternatives[altIdx] = mObj.selected;
      mObj.selected = swappedIn;
      renderDay();
    }

    function renderGrocery() {
      const g = activeJsonPlan.grocery;
      let html = `<div class="grocery-hdr"><div><h2 style="font-size:1.3rem;font-weight:800">Master Shopping List</h2><p style="font-size:.85rem;color:var(--text-muted)">Pantry items excluded &bull; ${activeJsonPlan.summary.duration}-day plan</p></div><button class="btn-swap" style="background:var(--primary);color:#fff" onclick="window.print()"><i class="fas fa-print" aria-hidden="true"></i> Print</button></div>`;
      for (const [cat, items] of Object.entries(g)) {
        if (!items || !items.length) continue;
        html += `<div class="g-cat"><div class="g-cat-title"><i class="fas fa-layer-group" aria-hidden="true"></i> ${cat}</div><div class="g-items">`;
        items.forEach(item => { html += `<label class="g-item"><input aria-label="checkbox input" type="checkbox"> ${item}</label>`; });
        html += `</div></div>`;
      }
      document.getElementById('view-grocery').innerHTML = html;
    }

    function renderWaterTracker() {
      const wrap = document.getElementById('water-glasses');
      let html = '';
      for (let i = 0; i < totalGlasses; i++) html += `<div class="glass ${i < waterFilled ? 'filled' : ''}" onclick="toggleGlass(${i})" title="250 ml">💧</div>`;
      wrap.innerHTML = html;
      updateWaterProgress();
    }

    function toggleGlass(idx) {
      waterFilled = idx < waterFilled ? idx : idx + 1;
      renderWaterTracker();
    }

    function updateWaterProgress() {
      const ml = waterFilled * 250;
      document.getElementById('water-progress').textContent = `${waterFilled} / ${totalGlasses} glasses consumed (${ml} ml of ${totalGlasses * 250} ml)`;
    }

    function resetWater() { waterFilled = 0; renderWaterTracker(); }

    function switchView(v) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('tb-' + v).classList.add('active');
      document.getElementById('view-plan').style.display = v === 'plan' ? 'block' : 'none';
      const gc = document.getElementById('view-grocery');
      gc.style.display = v === 'grocery' ? 'block' : 'none';
      if (v === 'grocery') gc.classList.add('show');
    }

    function clearPlan() {
      if (!confirm('Clear current plan?')) return;
      activeJsonPlan = null; currentDay = 1; waterFilled = 0;
      document.getElementById('active-dash').style.display = 'none';
      document.getElementById('empty-dash').style.display = 'block';
      document.getElementById('sum-bar').classList.remove('show');
      document.getElementById('water-tracker').classList.remove('show');
      document.getElementById('main-tabs').classList.remove('show');
      document.getElementById('day-nav').classList.remove('show');
      const notice = document.getElementById('filter-notice');
      if (notice) { notice.textContent = ''; notice.style.display = 'none'; }
    }

    document.getElementById('view-plan').style.display = 'block';
    document.getElementById('view-grocery').style.display = 'none';
  
;

/* Section2: SW registration removed for offline clone. */
