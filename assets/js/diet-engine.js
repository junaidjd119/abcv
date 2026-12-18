
/* Section 2 — Diet Planner shell engine (stage 10)
   Hard filters never leak. Selected cuisines are a hard pool filter too
   (Fix #8): a slot only falls back to another cuisine when no meal for
   the chosen cuisines passes the other filters (or the cuisine pool is
   exhausted for that day), and that fallback is labelled on the card
   and in the plan note — never served silently. No meal repeats within
   one day. Slot ratios keep existing values (decision note D6). */
(function(){
"use strict";
var STAGE=10;
if(window.__gtDiet)return;window.__gtDiet=STAGE;
var OLD_MEALS=[{"id": "B01", "type": "breakfast", "comp": "simple", "name": "Soothing Oatmeal & Boiled Apple", "cuisines": ["European", "American", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe", "heart-safe", "diabetes-safe"], "base_kcal": 300, "base_p": 10, "base_c": 55, "base_f": 5, "ingredients": ["Oats (50g)", "Apple (1 small, boiled)", "Water (200ml)", "Cinnamon (pinch)"], "prep": "Boil oats with water. Stir in soft boiled apple pieces. Very gentle on any stomach."}, {"id": "B02", "type": "breakfast", "comp": "advanced", "name": "Mediterranean Shakshuka", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "vegetarian", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["acidic", "spicy"], "base_kcal": 380, "base_p": 22, "base_c": 20, "base_f": 24, "ingredients": ["Eggs (3)", "Tomato Puree (150g)", "Onion (1 small)", "Bell Pepper (1/2)", "Olive Oil (1 tbsp)", "Cumin & Paprika"], "prep": "Saut\u00e9 onions & peppers, add tomatoes & spices. Simmer 5 min, crack eggs in, cover until set."}, {"id": "B03", "type": "breakfast", "comp": "simple", "name": "Rice Porridge & Egg", "cuisines": ["Chinese", "Asian"], "restrictions": ["halal", "no-dairy", "no-nuts"], "medicalTips": ["ibs-safe", "acidity-safe"], "base_kcal": 320, "base_p": 15, "base_c": 50, "base_f": 6, "ingredients": ["White Rice (50g dry)", "Chicken Broth (300ml)", "Egg (1 boiled)", "Ginger (1 thin slice)"], "prep": "Simmer rice in broth 45 min until broken down. Serve with peeled boiled egg."}, {"id": "B04", "type": "breakfast", "comp": "advanced", "name": "Indian Masala Omelette & Roti", "cuisines": ["Indian", "Pakistani"], "restrictions": ["halal", "vegetarian", "no-dairy", "no-nuts"], "medicalTags": ["spicy"], "base_kcal": 450, "base_p": 22, "base_c": 40, "base_f": 20, "ingredients": ["Eggs (3)", "Whole Wheat Roti (1)", "Onion (1/4)", "Tomato (1/4)", "Green Chili", "Oil (1 tsp)"], "prep": "Whisk eggs with veggies & spices. Cook omelette in oil. Serve with warm roti."}, {"id": "B05", "type": "breakfast", "comp": "simple", "name": "Greek Yogurt & Berry Bowl", "cuisines": ["European", "Mediterranean"], "restrictions": ["halal", "vegetarian", "no-gluten"], "medicalTags": ["heavy-dairy"], "base_kcal": 280, "base_p": 22, "base_c": 30, "base_f": 5, "ingredients": ["Greek Yogurt (200g)", "Mixed Berries (100g)", "Chia Seeds (1 tsp)"], "prep": "Combine in a bowl. Simple and protein-rich."}, {"id": "B06", "type": "breakfast", "comp": "simple", "name": "Scrambled Eggs on Sourdough", "cuisines": ["European", "American"], "restrictions": ["halal", "vegetarian", "no-nuts"], "medicalTips": ["acidity-safe", "ibs-safe"], "base_kcal": 350, "base_p": 20, "base_c": 30, "base_f": 15, "ingredients": ["Eggs (2)", "Sourdough Bread (2 slices)", "Butter (1 tsp)", "Salt (pinch)"], "prep": "Soft scramble eggs in butter. Serve on toasted sourdough."}, {"id": "B07", "type": "breakfast", "comp": "advanced", "name": "Japanese Salmon Breakfast", "cuisines": ["Asian"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["heart-safe", "acidity-safe"], "base_kcal": 400, "base_p": 30, "base_c": 40, "base_f": 12, "ingredients": ["Salmon Fillet (100g)", "White Rice (75g dry)", "Miso Soup (1 pkt)", "Steamed Spinach (50g)"], "prep": "Grill salmon lightly. Serve with steamed rice, hot miso, and soft spinach."}, {"id": "B08", "type": "breakfast", "comp": "simple", "name": "Banana Peanut Butter Toast", "cuisines": ["American", "European"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy"], "medicalTips": ["acidity-safe"], "base_kcal": 380, "base_p": 12, "base_c": 48, "base_f": 16, "ingredients": ["Whole Wheat Bread (2 slices)", "Banana (1 medium)", "Peanut Butter (1 tbsp)"], "prep": "Toast bread, spread peanut butter, top with sliced banana."}, {"id": "B09", "type": "breakfast", "comp": "simple", "name": "Smoothie Bowl (Tropical)", "cuisines": ["American", "European", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-gluten"], "medicalTips": ["heart-safe"], "base_kcal": 320, "base_p": 8, "base_c": 60, "base_f": 6, "ingredients": ["Frozen Mango (100g)", "Banana (1/2)", "Oat Milk (100ml)", "Granola (30g)", "Chia Seeds (1 tsp)"], "prep": "Blend mango and banana with oat milk. Pour into bowl, top with granola and chia."}, {"id": "B10", "type": "breakfast", "comp": "simple", "name": "Overnight Oats with Berries", "cuisines": ["European", "American", "Mediterranean"], "restrictions": ["halal", "vegetarian", "no-gluten"], "medicalTips": ["heart-safe", "diabetes-safe"], "base_kcal": 340, "base_p": 14, "base_c": 52, "base_f": 9, "ingredients": ["Rolled Oats (60g)", "Almond Milk (200ml)", "Mixed Berries (80g)", "Chia Seeds (1 tsp)", "Honey (1 tsp)"], "prep": "Mix oats with milk and chia, refrigerate overnight. Top with berries in the morning."}, {"id": "L01", "type": "lunch", "comp": "simple", "name": "Steamed Chicken & White Rice", "cuisines": ["European", "American", "Asian", "Indian", "Pakistani"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe", "diabetes-safe", "heart-safe"], "base_kcal": 420, "base_p": 45, "base_c": 45, "base_f": 5, "ingredients": ["Chicken Breast (150g)", "White Rice (75g dry)", "Zucchini (100g steamed)", "Salt (pinch)"], "prep": "Steam chicken and zucchini until very soft. Serve with plain white rice."}, {"id": "L02", "type": "lunch", "comp": "advanced", "name": "Chicken Biryani", "cuisines": ["Indian", "Pakistani"], "restrictions": ["halal", "no-nuts", "no-gluten"], "medicalTags": ["spicy"], "base_kcal": 600, "base_p": 40, "base_c": 70, "base_f": 18, "ingredients": ["Basmati Rice (75g dry)", "Chicken Thigh (150g)", "Biryani Masala", "Onion (1/2)", "Yogurt (1 tbsp)", "Oil (1 tbsp)"], "prep": "Marinate chicken with yogurt and spices. Layer with parboiled rice and steam until fragrant."}, {"id": "L03", "type": "lunch", "comp": "simple", "name": "Tuna & Bean Salad", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["raw-veg"], "base_kcal": 480, "base_p": 38, "base_c": 35, "base_f": 18, "ingredients": ["Canned Tuna (100g)", "White Beans (80g)", "Red Onion (1/4)", "Cucumber (50g)", "Olive Oil (1 tbsp)", "Lemon"], "prep": "Drain tuna and beans. Mix with vegetables, oil, and lemon juice."}, {"id": "L04", "type": "lunch", "comp": "simple", "name": "Gentle Daal & Rice", "cuisines": ["Indian", "Pakistani", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["acidity-safe", "heart-safe"], "medicalTags": ["high-fodmap"], "base_kcal": 400, "base_p": 20, "base_c": 60, "base_f": 5, "ingredients": ["Red Lentils (60g dry)", "Turmeric (1/2 tsp)", "Cumin (1/2 tsp)", "Carrot (50g)", "White Rice (50g dry)"], "prep": "Boil lentils and carrots with gentle spices until mushy. Serve over rice."}, {"id": "L05", "type": "lunch", "comp": "advanced", "name": "Tofu & Veggie Stir-Fry", "cuisines": ["Asian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts"], "medicalTips": ["ibs-safe", "acidity-safe", "heart-safe"], "base_kcal": 450, "base_p": 24, "base_c": 50, "base_f": 16, "ingredients": ["Firm Tofu (150g)", "Carrots (100g sliced)", "Bok Choy (100g)", "Soy Sauce (1 tbsp)", "Sesame Oil (1 tsp)", "Rice (50g)"], "prep": "Fry tofu, add veggies until soft. Toss in gentle sauce. Serve with rice."}, {"id": "L06", "type": "lunch", "comp": "simple", "name": "Mediterranean Chicken Wrap", "cuisines": ["Mediterranean", "European", "American"], "restrictions": ["halal", "no-dairy", "no-nuts"], "medicalTips": ["acidity-safe"], "base_kcal": 480, "base_p": 35, "base_c": 45, "base_f": 16, "ingredients": ["Grilled Chicken (120g)", "Whole Wheat Tortilla (1)", "Lettuce (50g)", "Hummus (2 tbsp)", "Cucumber (50g)"], "prep": "Spread hummus on tortilla. Add sliced chicken, lettuce, cucumber. Roll up."}, {"id": "L07", "type": "lunch", "comp": "advanced", "name": "Pakistani Chicken Karahi", "cuisines": ["Pakistani", "Indian"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["spicy"], "base_kcal": 520, "base_p": 42, "base_c": 15, "base_f": 32, "ingredients": ["Chicken (200g)", "Tomatoes (150g)", "Ginger-Garlic Paste", "Green Chilies", "Oil (2 tbsp)"], "prep": "Cook chicken with tomatoes, ginger-garlic, and green chilies in oil until tender."}, {"id": "L08", "type": "lunch", "comp": "simple", "name": "Egg Fried Rice", "cuisines": ["Asian"], "restrictions": ["halal", "no-dairy", "no-nuts"], "medicalTags": ["fried"], "base_kcal": 450, "base_p": 18, "base_c": 60, "base_f": 14, "ingredients": ["Cooked Rice (150g)", "Eggs (2)", "Frozen Peas & Corn (80g)", "Soy Sauce (1 tbsp)", "Sesame Oil (1 tsp)"], "prep": "Scramble eggs, push aside. Stir-fry rice with vegetables and soy sauce on high heat."}, {"id": "L09", "type": "lunch", "comp": "advanced", "name": "Mediterranean Grilled Fish Plate", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["heart-safe", "ibs-safe"], "base_kcal": 420, "base_p": 42, "base_c": 20, "base_f": 18, "ingredients": ["White Fish (180g)", "Roasted Vegetables (150g)", "Olive Oil (1 tbsp)", "Lemon Juice", "Mixed Herbs"], "prep": "Season fish with herbs, grill or bake. Serve with roasted zucchini, bell peppers."}, {"id": "L10", "type": "lunch", "comp": "simple", "name": "Grilled Chicken & Quinoa Bowl", "cuisines": ["Mediterranean", "American", "European"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["heart-safe", "diabetes-safe"], "base_kcal": 460, "base_p": 42, "base_c": 42, "base_f": 12, "ingredients": ["Chicken Breast (150g)", "Quinoa (60g dry)", "Cherry Tomatoes (80g)", "Olive Oil (1 tsp)", "Lemon Juice"], "prep": "Grill chicken. Cook quinoa. Serve together with halved tomatoes and lemon-oil dressing."}, {"id": "D01", "type": "dinner", "comp": "advanced", "name": "Bone Broth Beef Stew", "cuisines": ["European", "American"], "restrictions": ["no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe"], "base_kcal": 500, "base_p": 40, "base_c": 35, "base_f": 18, "ingredients": ["Lean Beef (150g)", "Bone Broth (300ml)", "Potatoes (150g peeled)", "Carrots (100g boiled)"], "prep": "Slow cook beef, potatoes, and carrots in bone broth until extremely tender."}, {"id": "D02", "type": "dinner", "comp": "advanced", "name": "Palak Paneer & Roti", "cuisines": ["Indian", "Pakistani"], "restrictions": ["halal", "vegetarian", "no-nuts"], "medicalTags": ["heavy-dairy", "spicy", "high-sat-fat"], "base_kcal": 550, "base_p": 25, "base_c": 45, "base_f": 30, "ingredients": ["Paneer (100g)", "Spinach (200g pureed)", "Whole Wheat Roti (2)", "Onion/Tomato Paste", "Cream (1 tbsp)"], "prep": "Cook onion-tomato base, add spinach puree, cream, spices. Simmer with paneer."}, {"id": "D03", "type": "dinner", "comp": "simple", "name": "Baked White Fish & Vegetables", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["heart-safe", "ibs-safe"], "base_kcal": 400, "base_p": 45, "base_c": 15, "base_f": 15, "ingredients": ["White Fish Fillet (200g)", "Zucchini (150g peeled)", "Olive Oil (1 tbsp)", "Thyme & Salt"], "prep": "Bake fish in foil with oil and zucchini at 200\u00b0C for 15 min."}, {"id": "D04", "type": "dinner", "comp": "simple", "name": "Sweet Potato & Turkey Mash", "cuisines": ["American", "European"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe"], "base_kcal": 480, "base_p": 40, "base_c": 55, "base_f": 12, "ingredients": ["Ground Turkey (150g)", "Sweet Potato (200g)", "Olive Oil (1 tsp)", "Salt & Herbs"], "prep": "Boil and mash sweet potato. Pan-cook turkey with mild herbs. Combine."}, {"id": "D05", "type": "dinner", "comp": "advanced", "name": "Chicken Tikka Masala", "cuisines": ["Indian", "Pakistani"], "restrictions": ["halal", "no-nuts"], "medicalTags": ["spicy", "heavy-dairy"], "base_kcal": 580, "base_p": 40, "base_c": 45, "base_f": 24, "ingredients": ["Chicken Breast (180g)", "Tomato Sauce (150g)", "Yogurt (2 tbsp)", "Naan (1 small)", "Garam Masala"], "prep": "Grill marinated chicken. Simmer in rich tomato-cream sauce with spices. Serve with naan."}, {"id": "D06", "type": "dinner", "comp": "advanced", "name": "Japanese Teriyaki Salmon", "cuisines": ["Asian"], "restrictions": ["halal", "no-dairy", "no-nuts"], "medicalTips": ["heart-safe"], "base_kcal": 520, "base_p": 38, "base_c": 50, "base_f": 18, "ingredients": ["Salmon Fillet (150g)", "Teriyaki Sauce (2 tbsp)", "Jasmine Rice (75g dry)", "Steamed Broccoli (100g)"], "prep": "Pan-sear salmon, glaze with teriyaki. Serve over rice with steamed broccoli."}, {"id": "D07", "type": "dinner", "comp": "simple", "name": "Boiled Chicken & Mashed Potato", "cuisines": ["European", "American", "Asian"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe", "heart-safe"], "base_kcal": 430, "base_p": 40, "base_c": 45, "base_f": 8, "ingredients": ["Chicken Breast (150g boiled)", "Potatoes (200g mashed)", "Salt (pinch)", "Olive Oil (1 tsp)"], "prep": "Boil chicken until fully cooked. Mash potatoes with a touch of oil. Very gentle."}, {"id": "D08", "type": "dinner", "comp": "advanced", "name": "Pakistani Daal Chawal", "cuisines": ["Pakistani", "Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["acidity-safe", "heart-safe"], "medicalTags": ["high-fodmap"], "base_kcal": 420, "base_p": 18, "base_c": 68, "base_f": 8, "ingredients": ["Masoor Daal (80g dry)", "Basmati Rice (80g dry)", "Onion (1/2)", "Tomato (1)", "Turmeric", "Cumin"], "prep": "Cook daal with onion, tomato, and mild spices. Serve over steamed basmati rice."}, {"id": "D09", "type": "dinner", "comp": "simple", "name": "Veggie Pasta", "cuisines": ["European", "Mediterranean", "American"], "restrictions": ["halal", "vegetarian", "no-nuts"], "medicalTips": ["acidity-safe"], "medicalTags": ["refined-carbs"], "base_kcal": 500, "base_p": 16, "base_c": 75, "base_f": 14, "ingredients": ["Whole Wheat Pasta (80g dry)", "Olive Oil (1 tbsp)", "Garlic (2 cloves)", "Broccoli (100g)", "Parmesan (15g)"], "prep": "Cook pasta. Saut\u00e9 garlic and broccoli in oil. Toss with pasta and parmesan."}, {"id": "D10", "type": "dinner", "comp": "advanced", "name": "Vietnamese Pho (Beef)", "cuisines": ["Asian"], "restrictions": ["no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe"], "base_kcal": 480, "base_p": 40, "base_c": 65, "base_f": 8, "ingredients": ["Beef Sirloin (150g thin)", "Rice Noodles (75g dry)", "Beef Broth (500ml)", "Star Anise", "Coriander"], "prep": "Simmer clear broth with spices. Pour boiling broth over noodles and raw beef to cook."}, {"id": "S01", "type": "snack", "comp": "simple", "name": "Rice Cakes & Banana", "cuisines": ["European", "American", "Asian", "Indian", "Pakistani", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe", "diabetes-safe"], "base_kcal": 180, "base_p": 3, "base_c": 40, "base_f": 1, "ingredients": ["Plain Rice Cakes (2)", "Ripe Banana (1 medium)"], "prep": "Slice banana over rice cakes. Very gentle on stomach."}, {"id": "S02", "type": "snack", "comp": "simple", "name": "Handful of Almonds", "cuisines": ["European", "American", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-gluten"], "medicalTips": ["heart-safe"], "base_kcal": 170, "base_p": 6, "base_c": 6, "base_f": 15, "ingredients": ["Raw Almonds (30g)"], "prep": "Eat raw or lightly toasted."}, {"id": "S03", "type": "snack", "comp": "simple", "name": "Chamomile Tea & Melon", "cuisines": ["European", "American", "Asian", "Indian", "Pakistani", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe"], "base_kcal": 80, "base_p": 1, "base_c": 20, "base_f": 0, "ingredients": ["Chamomile Tea (1 cup)", "Cantaloupe/Melon (150g)"], "prep": "Brew warm tea. Eat soft, hydrating melon."}, {"id": "S04", "type": "snack", "comp": "simple", "name": "Boiled Egg Whites", "cuisines": ["European", "American", "Asian", "Indian", "Pakistani", "Mediterranean"], "restrictions": ["halal", "vegetarian", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe", "heart-safe", "diabetes-safe"], "base_kcal": 88, "base_p": 20, "base_c": 2, "base_f": 0, "ingredients": ["Boiled Egg Whites (from 3 eggs)", "Salt (pinch)"], "prep": "Boil eggs hard, remove yolks. Pure lean protein."}, {"id": "S05", "type": "snack", "comp": "simple", "name": "Apple & Peanut Butter", "cuisines": ["American", "European"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-gluten"], "medicalTips": ["heart-safe"], "base_kcal": 276, "base_p": 8, "base_c": 25, "base_f": 16, "ingredients": ["Apple (1 medium)", "Peanut Butter (2 tbsp)"], "prep": "Slice apple and dip in peanut butter."}, {"id": "S06", "type": "snack", "comp": "simple", "name": "Protein Shake", "cuisines": ["European", "American", "Asian", "Indian", "Pakistani", "Mediterranean"], "restrictions": ["halal", "vegetarian", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe"], "base_kcal": 130, "base_p": 25, "base_c": 4, "base_f": 1, "ingredients": ["Whey Protein Powder (1 scoop)", "Water (250ml)"], "prep": "Shake in a bottle or blender. Fast pure protein."}, {"id": "S07", "type": "snack", "comp": "simple", "name": "Cucumber & Hummus", "cuisines": ["Mediterranean", "European", "American"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTips": ["ibs-safe", "acidity-safe", "heart-safe", "diabetes-safe"], "base_kcal": 150, "base_p": 6, "base_c": 14, "base_f": 8, "ingredients": ["Cucumber (100g sliced)", "Hummus (3 tbsp)"], "prep": "Dip cucumber slices in hummus. Simple and stomach-friendly."}, {"id": "S08", "type": "snack", "comp": "simple", "name": "Yogurt & Honey", "cuisines": ["European", "Mediterranean", "Indian", "Pakistani"], "restrictions": ["halal", "vegetarian", "no-nuts", "no-gluten"], "medicalTags": ["heavy-dairy"], "base_kcal": 160, "base_p": 10, "base_c": 25, "base_f": 3, "ingredients": ["Natural Yogurt (150g)", "Honey (1 tsp)"], "prep": "Drizzle honey over yogurt."}, {"id": "S09", "type": "snack", "comp": "simple", "name": "Dates & Walnuts", "cuisines": ["Indian", "Pakistani", "Mediterranean", "European"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-gluten"], "medicalTips": ["heart-safe"], "medicalTags": ["high-sugar"], "base_kcal": 228, "base_p": 4, "base_c": 35, "base_f": 8, "ingredients": ["Medjool Dates (3)", "Walnuts (15g)"], "prep": "Stuff each date with a walnut piece. Traditional energy snack."}, {"id": "S10", "type": "snack", "comp": "simple", "name": "Roasted Chickpeas", "cuisines": ["Indian", "Pakistani", "Mediterranean"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["spicy", "high-fodmap"], "base_kcal": 220, "base_p": 10, "base_c": 35, "base_f": 6, "ingredients": ["Canned Chickpeas (100g)", "Olive Oil (1 tsp)", "Chili & Chaat Masala"], "prep": "Drain chickpeas. Toss with oil and spices, roast at 200\u00b0C for 20 min."}];
var NEW_MEALS=[{"id": "B11", "type": "breakfast", "comp": "simple", "name": "Pakistani Anda (Egg) & Tomato Toast", "cuisines": ["Pakistani"], "restrictions": ["halal", "vegetarian", "no-nuts"], "medicalTags": ["fried"], "base_kcal": 312, "base_p": 21, "base_c": 28, "base_f": 13, "ingredients": ["Eggs (2)", "Whole Wheat Bread (2 slices)", "Tomato (50g)"], "prep": "Cook eggs with tomato, serve on toast.", "source": "nutrition-db"}, {"id": "B12", "type": "breakfast", "comp": "simple", "name": "Desi Chana Chaat Breakfast", "cuisines": ["Pakistani", "Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["high-fodmap", "spicy"], "base_kcal": 318, "base_p": 16, "base_c": 55, "base_f": 5, "ingredients": ["Chickpeas (80g dry)", "Cucumber (80g)", "Tomato (80g)"], "prep": "Toss cooked chickpeas with cucumber, tomato and chaat spices.", "source": "nutrition-db"}, {"id": "B13", "type": "breakfast", "comp": "simple", "name": "Tofu Bhurji & Toast", "cuisines": ["Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts"], "medicalTags": ["spicy"], "base_kcal": 277, "base_p": 21, "base_c": 31, "base_f": 9, "ingredients": ["Tofu (150g)", "Whole Wheat Bread (2 slices)", "Tomato (80g)"], "prep": "Crumble tofu, cook with tomato and spices, serve on toast.", "source": "nutrition-db"}, {"id": "B14", "type": "breakfast", "comp": "simple", "name": "Chinese Egg & Spinach Congee Bowl", "cuisines": ["Chinese", "Asian"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": [], "base_kcal": 286, "base_p": 12, "base_c": 45, "base_f": 6, "ingredients": ["White Rice (150g cooked)", "Egg (1)", "Spinach (60g)"], "prep": "Simmer rice, stir in egg and spinach until set.", "source": "nutrition-db"}, {"id": "B15", "type": "breakfast", "comp": "simple", "name": "Keto Eggs, Cheese & Avocado", "cuisines": ["American", "European"], "restrictions": ["halal", "vegetarian", "no-nuts", "no-gluten", "keto"], "medicalTags": ["high-sat-fat"], "base_kcal": 465, "base_p": 28, "base_c": 8, "base_f": 37, "ingredients": ["Eggs (3)", "Cheese (30g)", "Avocado (70g)"], "prep": "Scramble eggs with cheese, serve with avocado.", "source": "nutrition-db"}, {"id": "B16", "type": "breakfast", "comp": "simple", "name": "High-Protein Greek Yogurt Oats", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "vegetarian", "no-nuts"], "medicalTags": [], "base_kcal": 345, "base_p": 28, "base_c": 52, "base_f": 4, "ingredients": ["Greek Yogurt (200g)", "Oats (40g)", "Banana (80g)"], "prep": "Mix yogurt and oats, top with banana.", "source": "nutrition-db"}, {"id": "L11", "type": "lunch", "comp": "advanced", "name": "Pakistani Chicken & Brown Rice Plate", "cuisines": ["Pakistani"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["spicy"], "base_kcal": 514, "base_p": 56, "base_c": 53, "base_f": 7, "ingredients": ["Chicken Breast (150g)", "Brown Rice (180g cooked)", "Peas (80g)"], "prep": "Grill spiced chicken, serve with brown rice and peas.", "source": "nutrition-db"}, {"id": "L12", "type": "lunch", "comp": "advanced", "name": "Indian Rajma-Style Black Beans & Rice", "cuisines": ["Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["high-fodmap", "spicy"], "base_kcal": 490, "base_p": 22, "base_c": 98, "base_f": 2, "ingredients": ["Black Beans (180g cooked)", "White Rice (180g cooked)", "Tomato (100g)"], "prep": "Simmer beans in tomato gravy, serve over rice.", "source": "nutrition-db"}, {"id": "L13", "type": "lunch", "comp": "simple", "name": "Vegan Tempeh Quinoa Bowl", "cuisines": ["Mediterranean", "American"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": [], "base_kcal": 446, "base_p": 32, "base_c": 49, "base_f": 16, "ingredients": ["Tempeh (120g)", "Quinoa (150g cooked)", "Broccoli (100g)"], "prep": "Pan-fry tempeh, serve over quinoa with broccoli.", "source": "nutrition-db"}, {"id": "L14", "type": "lunch", "comp": "simple", "name": "Chinese Tofu & Broccoli Rice", "cuisines": ["Chinese", "Asian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts"], "medicalTags": [], "base_kcal": 412, "base_p": 23, "base_c": 62, "base_f": 10, "ingredients": ["Tofu (180g)", "White Rice (180g cooked)", "Broccoli (120g)"], "prep": "Stir-fry tofu and broccoli, serve over rice.", "source": "nutrition-db"}, {"id": "L15", "type": "lunch", "comp": "simple", "name": "Keto Chicken Avocado Salad", "cuisines": ["American", "Mediterranean"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten", "keto"], "medicalTags": [], "base_kcal": 422, "base_p": 49, "base_c": 13, "base_f": 20, "ingredients": ["Chicken Breast (150g)", "Avocado (100g)", "Cucumber (100g)"], "prep": "Slice grilled chicken over avocado and cucumber.", "source": "nutrition-db"}, {"id": "L16", "type": "lunch", "comp": "advanced", "name": "Desi Lentil & Potato Sabzi with Rice", "cuisines": ["Pakistani", "Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["high-fodmap"], "base_kcal": 480, "base_p": 22, "base_c": 95, "base_f": 1, "ingredients": ["Lentils (180g cooked)", "Potato (150g)", "White Rice (120g cooked)"], "prep": "Cook lentils and potato with gentle spices, serve with rice.", "source": "nutrition-db"}, {"id": "D11", "type": "dinner", "comp": "advanced", "name": "Pakistani Bhindi & Chicken with Rice", "cuisines": ["Pakistani"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["spicy"], "base_kcal": 459, "base_p": 47, "base_c": 53, "base_f": 5, "ingredients": ["Chicken Breast (130g)", "Okra (150g)", "White Rice (150g cooked)"], "prep": "Cook okra and chicken, serve with rice.", "source": "nutrition-db"}, {"id": "D12", "type": "dinner", "comp": "advanced", "name": "Indian Seitan Curry & Rice", "cuisines": ["Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts"], "medicalTags": ["spicy", "high-fodmap"], "base_kcal": 552, "base_p": 66, "base_c": 66, "base_f": 2, "ingredients": ["Seitan (80g)", "White Rice (180g cooked)", "Tomato (120g)"], "prep": "Simmer seitan in tomato curry, serve over rice.", "source": "nutrition-db"}, {"id": "D13", "type": "dinner", "comp": "simple", "name": "Vegan Edamame & Tofu Pasta Bowl", "cuisines": ["Asian", "Chinese"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts"], "medicalTags": [], "base_kcal": 433, "base_p": 32, "base_c": 51, "base_f": 13, "ingredients": ["Edamame (120g)", "Tofu (120g)", "Pasta (150g cooked)"], "prep": "Toss cooked pasta with tofu and edamame.", "source": "nutrition-db"}, {"id": "D14", "type": "dinner", "comp": "simple", "name": "Chinese Turkey & Vegetable Rice", "cuisines": ["Chinese", "Asian"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": [], "base_kcal": 470, "base_p": 51, "base_c": 57, "base_f": 5, "ingredients": ["Turkey (150g)", "White Rice (180g cooked)", "Broccoli (100g)"], "prep": "Stir-fry turkey and broccoli, serve over rice.", "source": "nutrition-db"}, {"id": "D15", "type": "dinner", "comp": "simple", "name": "Keto Salmon & Spinach", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten", "keto"], "medicalTags": [], "base_kcal": 436, "base_p": 35, "base_c": 10, "base_f": 29, "ingredients": ["Salmon (150g)", "Spinach (120g)", "Avocado (60g)"], "prep": "Bake salmon, serve with spinach and avocado.", "source": "nutrition-db"}, {"id": "D16", "type": "dinner", "comp": "advanced", "name": "Paneer & Peas with Pita", "cuisines": ["Indian", "Pakistani"], "restrictions": ["halal", "vegetarian", "no-nuts"], "medicalTags": ["heavy-dairy", "spicy"], "base_kcal": 511, "base_p": 29, "base_c": 51, "base_f": 21, "ingredients": ["Paneer (100g)", "Peas (100g)", "Pita Bread (60g)"], "prep": "Cook paneer and peas in spiced tomato base, serve with pita.", "source": "nutrition-db"}, {"id": "S11", "type": "snack", "comp": "simple", "name": "Pakistani Roasted Chana & Cucumber", "cuisines": ["Pakistani", "Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["high-fodmap"], "base_kcal": 158, "base_p": 8, "base_c": 27, "base_f": 2, "ingredients": ["Chickpeas (40g dry)", "Cucumber (80g)"], "prep": "Roast cooked chickpeas with spices, serve with cucumber.", "source": "nutrition-db"}, {"id": "S12", "type": "snack", "comp": "simple", "name": "Edamame Cup", "cuisines": ["Asian", "Chinese"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten", "keto"], "medicalTags": [], "base_kcal": 145, "base_p": 13, "base_c": 11, "base_f": 6, "ingredients": ["Edamame (120g)"], "prep": "Steam edamame with a pinch of salt.", "source": "nutrition-db"}, {"id": "S13", "type": "snack", "comp": "simple", "name": "Greek Yogurt & Apple", "cuisines": ["Mediterranean", "European"], "restrictions": ["halal", "vegetarian", "no-nuts", "no-gluten"], "medicalTags": [], "base_kcal": 140, "base_p": 15, "base_c": 19, "base_f": 1, "ingredients": ["Greek Yogurt (150g)", "Apple (100g)"], "prep": "Serve yogurt with chopped apple.", "source": "nutrition-db"}, {"id": "S14", "type": "snack", "comp": "simple", "name": "Cottage Cheese & Tomato", "cuisines": ["European", "American"], "restrictions": ["halal", "vegetarian", "no-nuts", "no-gluten", "keto"], "medicalTags": [], "base_kcal": 161, "base_p": 17, "base_c": 8, "base_f": 7, "ingredients": ["Cottage Cheese (150g)", "Tomato (80g)"], "prep": "Serve cottage cheese with tomato.", "source": "nutrition-db"}, {"id": "S15", "type": "snack", "comp": "simple", "name": "Pumpkin Seeds & Banana", "cuisines": ["American", "European"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-gluten"], "medicalTags": [], "base_kcal": 229, "base_p": 9, "base_c": 26, "base_f": 13, "ingredients": ["Pumpkin Seeds (25g)", "Banana (100g)"], "prep": "Eat seeds with banana.", "source": "nutrition-db"}, {"id": "S16", "type": "snack", "comp": "simple", "name": "Soy Milk & Oats Shake", "cuisines": ["Asian", "American"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts"], "medicalTags": [], "base_kcal": 252, "base_p": 13, "base_c": 35, "base_f": 7, "ingredients": ["Soy Milk (250ml)", "Oats (30g)"], "prep": "Blend soy milk and oats until smooth.", "source": "nutrition-db"}, {"id": "D17", "type": "dinner", "comp": "simple", "name": "Pakistani Chana Masala & Rice", "cuisines": ["Pakistani", "Indian"], "restrictions": ["halal", "vegetarian", "vegan", "no-dairy", "no-nuts", "no-gluten"], "medicalTags": ["spicy", "high-fodmap"], "base_kcal": 471, "base_p": 18, "base_c": 89, "base_f": 5, "ingredients": ["Chickpeas (70g dry)", "Tomato (120g)", "White Rice (150g cooked)"], "prep": "Simmer chickpeas in tomato masala, serve over rice.", "source": "nutrition-db"}, {"id": "B17", "type": "breakfast", "comp": "simple", "name": "Keto Cheese Omelette & Spinach", "cuisines": ["European", "American"], "restrictions": ["halal", "vegetarian", "no-nuts", "no-gluten", "keto"], "medicalTags": ["high-sat-fat"], "base_kcal": 407, "base_p": 31, "base_c": 4, "base_f": 30, "ingredients": ["Eggs (3)", "Cheese (40g)", "Spinach (60g)"], "prep": "Cook omelette with cheese and spinach.", "source": "nutrition-db"}, {"id": "L17", "type": "lunch", "comp": "simple", "name": "Keto Grilled Chicken & Cheese Plate", "cuisines": ["American"], "restrictions": ["halal", "no-nuts", "no-gluten", "keto"], "medicalTags": ["high-sat-fat"], "base_kcal": 443, "base_p": 62, "base_c": 3, "base_f": 19, "ingredients": ["Chicken Breast (160g)", "Cheese (40g)", "Spinach (80g)"], "prep": "Grill chicken, melt cheese on top, serve with spinach.", "source": "nutrition-db"}, {"id": "D18", "type": "dinner", "comp": "simple", "name": "Keto Tuna Avocado Bowl", "cuisines": ["Mediterranean", "American"], "restrictions": ["halal", "no-dairy", "no-nuts", "no-gluten", "keto"], "medicalTags": [], "base_kcal": 436, "base_p": 50, "base_c": 10, "base_f": 24, "ingredients": ["Tuna (150g)", "Avocado (100g)", "Egg (1)"], "prep": "Flake tuna over avocado with a boiled egg.", "source": "nutrition-db"}];
function pool(){return STAGE>=5?OLD_MEALS.concat(NEW_MEALS):OLD_MEALS;}
function $(id){return document.getElementById(id);}
function slug(){var m=location.pathname.match(/\/([\w-]+)\.html/);return m?m[1]:"";}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function fmt(n){return Math.round(n).toLocaleString("en-US");}
var HEALTH_EX={ibs:["spicy","heavy-dairy","high-fodmap","raw-veg"],acidity:["acidic","spicy","fried"],
 diabetes:["refined-carbs","high-sugar"],heart:["high-sat-fat","fried"]};
var MACRO_PRESETS={balanced:{p:30,c:45,f:25},"high-protein":{p:40,c:40,f:20},"low-carb":{p:40,c:25,f:35},keto:{p:25,c:10,f:65}}; /* v13: canonical GTFormula splits */
var plan=null,currentDay=1,confirmCustom=false;
function chips(id){return [...document.querySelectorAll("#"+id+" .chip.active")].map(c=>c.dataset.v);}
function readInputs(){
 var imperial=$("imperial-grp")&&$("imperial-grp").style.display!=="none";
 var wKg=imperial?parseFloat($("weight_lb").value)/2.20462:parseFloat($("weight_kg").value);
 var hCm=imperial?(parseFloat($("height_ft").value)*12+(parseFloat($("height_in").value)||0))*2.54:parseFloat($("height_cm").value);
 return {gender:$("gender").value,age:parseInt($("age").value),weightKg:wKg,heightCm:hCm,imperial:imperial,
  weight_kg:$("weight_kg").value,height_cm:$("height_cm").value,weight_lb:$("weight_lb").value,height_ft:$("height_ft").value,height_in:$("height_in").value,
  activity:$("activity").value,goal:$("goal").value,macroTweak:$("macroTweak").value,
  customCalories:parseInt($("customCalories").value)||0,duration:parseInt($("duration").value)||7,
  mealsPerDay:parseInt($("mealsPerDay").value)||5,healthCondition:$("healthCondition").value,
  pantry:$("pantry").value,cuisines:chips("c-cuisines"),restrictions:chips("c-restrictions")};
}
function activityMult(a){return {sedentary:1.2,light:1.375,moderate:1.55,active:1.725,athlete:1.9}[a]||1.55;}
function targetFor(inp){
 var bmr=window.GTFormula?GTFormula.mifflin(inp.gender,inp.weightKg,inp.heightCm,inp.age)
   :10*inp.weightKg+6.25*inp.heightCm-5*inp.age+(inp.gender==="female"?-161:5);
 var tdee=Math.round(bmr*activityMult(inp.activity));
 var tierDelta={extreme:-750,safe:-500,mild:-250,maintain:0,lean:250,bulk:500,
  "weight-loss":-500,"muscle-gain":500}[inp.goal];
 if(tierDelta===undefined)tierDelta=0;
 var raw=inp.customCalories>0?inp.customCalories:tdee+tierDelta;
 var floor=inp.gender==="female"?1200:1500;
 var target=raw,floored=false;
 if(STAGE>=2&&!inp.customCalories&&raw<floor){target=floor;floored=true;}
 return {bmr:Math.round(bmr),tdee:tdee,raw:raw,target:target,floor:floor,floored:floored,tierDelta:tierDelta};
}
function macroTargets(kcal,preset){
 var pr=MACRO_PRESETS[preset]||MACRO_PRESETS.balanced;
 var p=Math.round(kcal*pr.p/100/4),f=Math.round(kcal*pr.f/100/9),c=Math.round((kcal-p*4-f*9)/4);
 return {p:p,c:c,f:f,pct:pr};
}
function hardFilter(m,inp){
 /* v10: keto = hard carb cap (tag not required, pool was starved);
    nut-free = tag AND ingredient-level check, zero leakage incl. swaps */
 if(!inp.restrictions.every(r=>r==="keto"||m.restrictions.includes(r)))return false;
 if(inp.restrictions.includes("keto")&&m.base_c>30)return false; /* v12: 0.5 portion of a 30g meal serves <=15g; scaledMeal caps it */
 if(inp.restrictions.includes("no-nuts")&&/almond|walnut|peanut|cashew|hazelnut|pecan|pistachio/i.test(m.name+" "+(m.ingredients||[]).join(" ")))return false;
 if(inp.healthCondition==="diabetes"&&/honey|added sugar|syrup/i.test(m.name+" "+(m.ingredients||[]).join(" ")))return false;
 var ex=HEALTH_EX[inp.healthCondition]||[];
 if(m.medicalTags&&m.medicalTags.some(t=>ex.includes(t)))return false;
 return true;
}
/* Fix #8: does this meal belong to one of the selected cuisines?
   Tag match is not enough when the name itself claims another cuisine
   (e.g. "Pakistani Chicken Karahi" is tagged Indian too, but a user who
   picked Indian + Mediterranean must not be served a Pakistani-named
   meal). Japanese/Vietnamese count as Asian, Desi as Indian/Pakistani. */
var NAME_CUISINES=[["pakistani",["Pakistani"]],["indian",["Indian"]],
 ["mediterranean",["Mediterranean"]],["chinese",["Chinese"]],
 ["japanese",["Asian"]],["vietnamese",["Asian"]],["american",["American"]],
 ["european",["European"]],["asian",["Asian"]],["desi",["Indian","Pakistani"]]];
function cuisineMatch(meal,selected){
 if(!selected||!selected.length)return true;
 if(!(meal.cuisines||[]).some(c=>selected.includes(c)))return false;
 var name=" "+String(meal.name||"").toLowerCase()+" ";
 for(var i=0;i<NAME_CUISINES.length;i++){
  if(name.indexOf(" "+NAME_CUISINES[i][0]+" ")>=0||name.indexOf(" "+NAME_CUISINES[i][0]+"-")>=0){
   if(!NAME_CUISINES[i][1].some(c=>selected.includes(c)))return false;
  }
 }
 return true;
}
function slotStructure(n){
 if(n===3)return["breakfast","lunch","dinner"];
 if(n===4)return["breakfast","lunch","dinner","snack1"];
 if(n===5)return["breakfast","snack1","lunch","snack2","dinner"];
 return["breakfast","snack1","lunch","snack2","dinner","snack3"];
}
function slotRatios(n){
 return n===3?{breakfast:.28,lunch:.37,dinner:.35}
 :n===4?{breakfast:.25,lunch:.30,dinner:.30,snack1:.15}
 :n===5?{breakfast:.25,snack1:.10,lunch:.25,snack2:.10,dinner:.30}
 :{breakfast:.20,snack1:.10,lunch:.25,snack2:.10,dinner:.25,snack3:.10};
}
var LABELS={breakfast:"Breakfast",lunch:"Lunch",dinner:"Dinner",snack1:"Morning Snack",snack2:"Afternoon Snack",snack3:"Evening Snack"};
function multiplierFor(meal,budget){
 var raw=budget/meal.base_kcal;
 if(STAGE<7)return raw;
 var steps=[0.5,0.75,1,1.25,1.5,1.75,2];
 var best=steps[0],bd=1e9;
 steps.forEach(s=>{var d=Math.abs(s-raw);if(d<bd){bd=d;best=s;}});
 return best;
}
function scaleIngredient(s,mult){
 var placeholders=[];
 /* fractions first: 1/2 tsp x2 = 1 tsp (protected from second pass) */
 s=s.replace(/(\d+)\/(\d+)(\s*(?:tsp|tbsp|cup|slice|scoop|pkt|large|small|medium)?)/g,function(m,a,b,u){
  var v=(+a/+b)*mult;
  var txt=v>=1?(Math.round(v*2)/2).toString():(v===0.5?"1/2":v===0.25?"1/4":v.toFixed(2).replace(/0+$/,"").replace(/\.$/,""));
  placeholders.push(txt+u);return "\u0001"+(placeholders.length-1)+"\u0002";
 });
 s=s.replace(/(\d+(?:\.\d+)?)(g|ml| tsp| tbsp| scoop| pkt| slice| cup| large| small| medium)/g,function(m,n,u){
  var v=parseFloat(n)*mult;
  var r=u==="g"||u==="ml"?Math.max(1,Math.round(v)):Math.max(0.5,Math.round(v*2)/2);
  return r+u;
 });
 /* count items: Eggs (3) */
 s=s.replace(/\((\d+)\)/g,function(m,n){return "("+Math.max(1,Math.round(+n*mult))+")";});
 s=s.replace(/\u0001(\d+)\u0002/g,function(m,i){return placeholders[+i];});
 return s;
}
function scaledMeal(meal,budget,inp){
 var mult=multiplierFor(meal,budget);
 /* v11: keto cap applies AFTER portion scaling — chip promise
    "<=15g carbs/meal" must hold for the served portion. */
 if(inp&&inp.restrictions&&inp.restrictions.includes("keto")&&meal.base_c>0){
  var cap=15/meal.base_c;
  if(mult>cap){var steps=[0.5,0.75,1,1.25,1.5,1.75,2];mult=0.5;
   steps.forEach(function(st){if(st<=cap)mult=st});}
 }
 return {mealId:meal.id,multiplier:mult,name:meal.name,comp:meal.comp,cuisines:meal.cuisines,
  restrictions:meal.restrictions,medicalTags:meal.medicalTags||[],medicalTips:meal.medicalTips||[],
  macros:(function(){var p=Math.round(meal.base_p*mult),c=Math.round(meal.base_c*mult),f=Math.round(meal.base_f*mult);return{kcal:p*4+c*4+f*9,p:p,c:c,f:f};})(),
  ingredients:meal.ingredients.map(i=>scaleIngredient(i,mult)),prep:meal.prep,budget:Math.round(budget)};
}
function scoreMeal(meal,budget,slotMacro,inp,usedToday,usedYesterday){
 var s=scaledMeal(meal,budget,inp);
 var score=0;
 score-=Math.abs(s.macros.kcal-budget)/Math.max(1,budget)*100;      /* calorie fit */
 score-=(slotMacro.p-s.macros.p>0?(slotMacro.p-s.macros.p)*(slotMacro.p>50?10:5):(s.macros.p-slotMacro.p)*1.5); /* v13: under-protein hurts more */
 score-=Math.abs(s.macros.c-slotMacro.c)*(inp.restrictions.includes("keto")?3:0.5); if(inp.restrictions.includes("keto")&&s.macros.c>20)score-=60;
 score-=Math.abs(s.macros.f-slotMacro.f)*0.8;
 if(inp.cuisines.length&&meal.cuisines.some(c=>inp.cuisines.includes(c)))score+=10; /* cuisine soft */
 if(usedToday.has(meal.id))score-=60;                               /* variety */
 if(usedYesterday.has(meal.id))score-=Math.min(50,45+40*((usedYesterday.get&&usedYesterday.get(meal.id))||1)); /* v13: variety capped */
 score-=Math.abs(s.multiplier-1)*8;                                 /* portion sanity */
 return score;
}
function repairDay13(meals,pools,ratios,t,macros,inp){
  function objective(ms){var tt=dayTotals(ms);
    return Math.abs(tt.kcal-t.target)*0.5+Math.max(0,macros.p-tt.p)*14
          +Math.max(0,tt.p-macros.p)*2+Math.abs(tt.c-macros.c)*1.5;}
  for(var pass=0;pass<3;pass++){
    var cur=objective(meals),improved=false;
    for(var i=0;i<meals.length;i++){
      if(meals[i].empty||!meals[i].selected)continue;
      var type=meals[i].slot.startsWith("snack")?"snack":meals[i].slot;
      var budget=t.target*ratios[meals[i].slot];
      for(var j=0;j<pools[type].length;j++){
        if(pools[type][j].id===meals[i].selected.mealId)continue;
        /* Fix #8: repair must not repeat a meal already served that day */
        if(meals.some((m,k)=>k!==i&&m.selected&&m.selected.mealId===pools[type][j].id))continue;
        var trial=meals.slice();
        trial[i]={slot:meals[i].slot,label:meals[i].label,
                  selected:scaledMeal(pools[type][j],budget,inp),poolSize:pools[type].length,
                  cuisineFallback:!!(inp.cuisines.length&&!cuisineMatch(pools[type][j],inp.cuisines))};
        var o=objective(trial);
        if(o<cur-1){meals=trial;cur=o;improved=true;}
      }
    }
    if(!improved)break;
  }
  return meals;
}
function generate(inp){
 var t=targetFor(inp);
 var macros=macroTargets(t.target,inp.macroTweak);
 var structure=slotStructure(inp.mealsPerDay),ratios=slotRatios(inp.mealsPerDay);
 var all=pool();
 var pools={},hardPools={};
 ["breakfast","lunch","dinner","snack"].forEach(type=>{
  hardPools[type]=all.filter(m=>m.type===type&&hardFilter(m,inp));
  /* Fix #8: selected cuisines filter the pool; they are not just a
     scoring nudge. Fallback to the full hard-filtered pool only when
     no chosen-cuisine meal exists for this slot. */
  pools[type]=inp.cuisines.length
   ?hardPools[type].filter(m=>cuisineMatch(m,inp.cuisines))
   :hardPools[type];
  if(!pools[type].length)pools[type]=hardPools[type];
 });
 /* v12: an empty slot (keto+vegetarian lunch/dinner) borrows other meal
    types that pass the same hard filter instead of staying empty.
    Fix #8: borrowed meals still respect the chosen cuisines first. */
 ["breakfast","lunch","dinner","snack"].forEach(type=>{
  if(!pools[type].length){
   hardPools[type]=all.filter(m=>hardFilter(m,inp));
   var borrowed=inp.cuisines.length
    ?hardPools[type].filter(m=>cuisineMatch(m,inp.cuisines)):hardPools[type];
   pools[type]=borrowed.length?borrowed:hardPools[type];
  }
 });
 /* shuffle-bag per type */
 var bags={};
 function draw(type){
  if(!bags[type]||!bags[type].length)bags[type]=[...pools[type]].sort(()=>Math.random()-0.5);
  return bags[type].pop();
 }
 var days=[],prevIds=new Set(),cumIds=new Map();
 for(var d=1;d<=inp.duration;d++){
  var bestDay=null,bestScore=-1e18;
  var attempts=STAGE>=6?40:1;
  for(var a=0;a<attempts;a++){
   var used=new Set(),meals=[],score=0;
   structure.forEach(slot=>{
    var type=slot.startsWith("snack")?"snack":slot;
    var budget=t.target*ratios[slot];
    var slotMacro={p:macros.p*ratios[slot],c:macros.c*ratios[slot],f:macros.f*ratios[slot]};
    if(!pools[type].length){meals.push({slot:slot,label:LABELS[slot],empty:true,poolSize:0});score-=200;return;}
    /* Fix #8: a meal already served today is excluded, not just
       penalised — the same snack can never appear twice in one day.
       Only if the chosen-cuisine pool is exhausted for today (e.g.
       Chinese has one snack) does the slot fall back to another
       cuisine, and that meal is flagged cuisineFallback. Repeating a
       meal is the last resort when no other meal passes the filters. */
    var avail=pools[type].filter(m=>!used.has(m.id));
    if(!avail.length&&inp.cuisines.length)
     avail=(hardPools[type]||[]).filter(m=>!used.has(m.id));
    if(!avail.length)avail=pools[type].slice();
    const candidates=[...avail].sort((x,y)=>scoreMeal(y,budget,slotMacro,inp,used,cumIds)-scoreMeal(x,budget,slotMacro,inp,used,cumIds));
    var top=candidates.slice(0,Math.min((inp.duration>7||inp.mealsPerDay<=3)?6:3,candidates.length));
    var chosen=top[Math.floor(Math.random()*top.length)];
    /* shuffle-bag variety: prefer bag draw when it is in top half */
    if(STAGE>=7&&a===0){var bagged=draw(type);if(bagged&&avail.includes(bagged)&&candidates.indexOf(bagged)<Math.ceil(candidates.length/2))chosen=bagged;}
    used.add(chosen.id);
    score+=scoreMeal(chosen,budget,slotMacro,inp,new Set(),cumIds);
    meals.push({slot:slot,label:LABELS[slot],selected:scaledMeal(chosen,budget,inp),poolSize:pools[type].length,
     cuisineFallback:!!(inp.cuisines.length&&!cuisineMatch(chosen,inp.cuisines))});
   });
   var totals=dayTotals(meals);
   var pGap13=macros.p-totals.p; /* v13: under-target protein hurts far more than over */
   score-=Math.abs(totals.kcal-t.target)*0.5+(pGap13>0?pGap13*14:-pGap13*2)+Math.abs(totals.c-macros.c)*1.5;
   meals.forEach(m=>{if(m.selected&&cumIds.has(m.selected.mealId))score-=Math.min(60,30*cumIds.get(m.selected.mealId))}); /* v13: variety capped */
   var dayIds=meals.map(m=>m.selected?m.selected.mealId:"").join(",");
   if(prevIds.size&&dayIds===[...prevIds].join(","))score-=500;
   if(score>bestScore){bestScore=score;bestDay=meals;}
  }
  bestDay=repairDay13(bestDay,pools,ratios,t,macros,inp); /* v13 repair before variety bookkeeping */
  days.push({day:d,meals:bestDay});
  prevIds=new Set(bestDay.filter(m=>m.selected).map(m=>m.selected.mealId));prevIds.forEach(id=>cumIds.set(id,(cumIds.get(id)||0)+1));
 }
 /* alternatives: same hard filter, ±20% budget */
 days.forEach(day=>{
  /* Fix #8: swap options come from the same cuisine-filtered pool and
     never offer a meal already served elsewhere that day */
  var dayIds=new Set(day.meals.filter(m=>m.selected).map(m=>m.selected.mealId));
  day.meals.forEach(mObj=>{
  if(mObj.empty){mObj.alternatives=[];return;}
  var type=mObj.slot.startsWith("snack")?"snack":mObj.slot;
  var budget=mObj.selected.budget;
  mObj.alternatives=pools[type].filter(m=>!dayIds.has(m.id)
   &&(!inp.cuisines.length||cuisineMatch(m,inp.cuisines)))
   .map(m=>scaledMeal(m,budget,inp))
   .filter(s=>STAGE<9||Math.abs(s.macros.kcal-budget)<=budget*(inp.restrictions.includes("keto")?0.45:0.2))
   .sort((x,y)=>Math.abs(x.macros.kcal-budget)-Math.abs(y.macros.kcal-budget))
   .slice(0,3);
  });
 });
 var waterL=Math.min(inp.weightKg*0.033,5.0);
 return {version:2,inputs:inp,summary:{duration:inp.duration,tdee:t.tdee,bmr:t.bmr,dailyKcal:t.target,rawKcal:t.raw,
  floor:t.floor,floored:t.floored,water:Math.round(waterL*10)/10,macros:macros,
  poolSizes:{breakfast:pools.breakfast.length,lunch:pools.lunch.length,dinner:pools.dinner.length,snack:pools.snack.length},
  cuisineFallback:days.some(day=>day.meals.some(m=>m.cuisineFallback))},
  days:days,currentDay:1,water:{},groceryChecked:[],savedAt:new Date().toISOString()};
}
function dayTotals(meals){
 return meals.reduce((t,m)=>{if(m.selected){t.kcal+=m.selected.macros.kcal;t.p+=m.selected.macros.p;t.c+=m.selected.macros.c;t.f+=m.selected.macros.f;}return t;},{kcal:0,p:0,c:0,f:0});
}
/* grocery */
var AISLES=[["Produce",["onion","tomato","spinach","potato","carrot","broccoli","pepper","avocado","garlic","ginger","lemon","apple","berry","berries","cucumber","melon","banana","mango","dates","peas","corn","zucchini","okra"]],
["Proteins & Dairy",["chicken","beef","turkey","fish","salmon","tuna","egg","eggs","yogurt","cheese","paneer","tofu","tempeh","seitan","edamame","milk","cream","butter","shrimp"]],
["Grains & Carbs",["rice","oat","oats","roti","bread","sourdough","quinoa","noodle","pasta","lentil","lentils","beans","chickpeas","tortilla","naan","flour","granola","pita"]],
["Pantry & Spices",["oil","sauce","honey","ghee","almond","walnut","peanut butter","peanut","masala","cumin","salt","soy","hummus","chia","protein","tea","sugar","cinnamon","turmeric","paprika","miso"]]];
function normalizeName(name){
 return name.toLowerCase().replace(/\(.*?\)/g,"").replace(/\b(dry|cooked|steamed|boiled|frozen|canned|whole wheat|white|brown|basmati|red|green|mixed|greek|rolled|thin slice)\b/g,"")
  .replace(/\s+/g," ").trim().replace(/oes$/,"o").replace(/ies$/,"y").replace(/s$/,"");
}
function parseIngredient(s){
 var m=s.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
 if(!m)return {name:s.trim(),qty:null,unit:""};
 var inside=m[2].trim();
 var q=inside.match(/^([\d.]+)\s*(g|ml|tsp|tbsp|cup|scoop|pkt|slice|slices|large|small|medium)?/);
 if(!q)return {name:m[1].trim(),qty:null,unit:inside};
 return {name:m[1].trim(),qty:parseFloat(q[1]),unit:(q[2]||"piece").replace(/s$/,"")};
}
function pantryMatch(ingredientName,pantryItems){
 var norm=normalizeName(ingredientName),tokens=norm.split(" ");
 return pantryItems.some(p=>{
  var pn=normalizeName(p);if(!pn)return false;
  if(norm===pn)return true;
  var pt=pn.split(" ");
  if(pt.length===1)return tokens[0]===pt[0]||tokens[tokens.length-1]===pt[0]; /* chicken matches Chicken Thigh; rice matches White Rice */
  return norm.indexOf(pn)>=0;
 });
}
function buildGrocery(){
 var pantryItems=(plan.inputs.pantry||"").split(",").map(s=>s.trim()).filter(Boolean);
 var map={};
 plan.days.forEach(day=>day.meals.forEach(m=>{
  if(!m.selected)return;
  m.selected.ingredients.forEach(ing=>{
   var parsed=parseIngredient(ing);
   if(/^water$/i.test(parsed.name.trim()))return; /* v11: not a shopping item */
   if(parsed.qty===0)return; /* v11: zero-quantity lines are noise */
   if(pantryMatch(parsed.name,pantryItems))return;
   /* v10: merge tsp into tbsp so Oil does not split into two lines */
   if(parsed.unit==="tsp"&&parsed.qty){parsed.qty=parsed.qty/3;parsed.unit="tbsp";}
   if(/^(large|small|medium|slice)$/.test(parsed.unit))parsed.unit="piece"; /* v12: count units merge */
   var key=normalizeName(parsed.name)+"|"+parsed.unit;
   if(!map[key])map[key]={name:parsed.name,qty:0,unit:parsed.unit,count:0};
   if(parsed.qty)map[key].qty+=parsed.qty;
   map[key].count++;
  });
 }));
 var out={};
 Object.values(map).forEach(item=>{
  var low=item.name.toLowerCase(),cat="Other";
  for(var i=0;i<AISLES.length;i++){if(AISLES[i][1].some(kw=>low.indexOf(kw)>=0)){cat=AISLES[i][0];break;}}
  if(!out[cat])out[cat]=[];
  out[cat].push(item);
 });
 Object.values(out).forEach(list=>list.sort((a,b)=>a.name.localeCompare(b.name)));
 return out;
}
/* rendering */
function note(html,cls){
 var n=$("gtDietNote");
 if(!n){n=document.createElement("div");n.id="gtDietNote";var dash=$("active-dash");if(dash)dash.parentNode.insertBefore(n,dash);}
 n.className="gt-diet-note "+(cls||"");n.innerHTML=html;n.style.display=html?"block":"none";
}
function renderAll(){
 if(!plan)return;
 currentDay=plan.currentDay||1;
 $("empty-dash").style.display="none";
 $("active-dash").style.display="block";
 $("main-tabs").classList.add("show");$("sum-bar").classList.add("show");$("water-tracker").classList.add("show");
 var s=plan.summary;
 $("sb-days").textContent=s.duration;$("sb-tdee").textContent=fmt(s.tdee);
 $("sb-target").textContent=fmt(s.dailyKcal);$("sb-protein").textContent=s.macros.p+"g";
 $("sb-water").textContent=s.water+"L";
 var nav=$("day-nav");nav.classList.add("show");
 nav.innerHTML=plan.days.map(d=>'<button type="button" class="day-btn'+(d.day===currentDay?" active":"")+'" data-gt-day="'+d.day+'">Day '+d.day+"</button>").join("");
 nav.querySelectorAll("[data-gt-day]").forEach(b=>b.addEventListener("click",function(){plan.currentDay=+b.dataset.gtDay;renderAll();persist();}));
 renderDay();renderGrocery();renderWater();
 var msgs=[];
 if(s.floored)msgs.push("<strong>Safe minimum applied:</strong> goal target "+fmt(s.rawKcal)+" kcal is below the "+fmt(s.floor)+" kcal floor, so the plan uses "+fmt(s.dailyKcal)+" kcal/day.");
 var emptySlots=[];
 plan.days[0].meals.forEach(m=>{if(m.empty)emptySlots.push(m.label);});
 if(emptySlots.length)msgs.push("<strong>No meals match your filters for: "+esc(emptySlots.join(", "))+".</strong> Those slots are left empty — forbidden meals are never added. Loosen a restriction or health filter to fill them.");
 var chosenCuisines=(plan.inputs&&plan.inputs.cuisines)||[];
 var fbSlots=plan.days[currentDay-1].meals
  .filter(m=>m.selected&&chosenCuisines.length&&!cuisineMatch(m.selected,chosenCuisines))
  .map(m=>m.label);
 if(fbSlots.length)msgs.push("<strong>Cuisine note:</strong> no "+esc(chosenCuisines.join(" / "))+
  " meal matches your other filters for "+esc(fbSlots.join(", "))+" on Day "+currentDay+
  ", so the closest alternative is shown for that slot and labelled on its card. Add another cuisine or remove a restriction for more choice.");
 var totals=dayTotals(plan.days[currentDay-1].meals);
 if(totals.kcal<s.dailyKcal-Math.max(s.dailyKcal*0.05,75))msgs.push("<strong>Portion cap note:</strong> Day "+currentDay+" totals "+fmt(totals.kcal)+" kcal against "+fmt(s.dailyKcal)+" kcal target because portions are capped at 2× a base meal. Add a snack or a calorie-dense side rather than forcing unrealistic portions.");
 if(Math.abs(totals.p-s.macros.p)>10)msgs.push("<strong>Honest macro note:</strong> Day "+currentDay+" protein is "+totals.p+"g against a "+s.macros.p+"g target with the meals that pass your filters."+(totals.p<s.macros.p?" The plan does not invent protein to hide the gap — add a protein snack or shake to close it.":""));
 if(plan.inputs.age<18)msgs.push("<strong>Under 18:</strong> adult calorie targets may not be suitable. Talk to a doctor or registered dietitian.");
 note(msgs.join("<br>"),msgs.length?"":"gt-diet-ok");
 if(!msgs.length)note("<strong>Plan ready:</strong> "+fmt(s.dailyKcal)+" kcal/day target, all meals match your selected "+(chosenCuisines.length?esc(chosenCuisines.join(" / "))+" cuisines and ":"")+"restrictions.","gt-diet-ok");
}
function renderDay(){
 var day=plan.days.find(d=>d.day===currentDay);if(!day)return;
 var health=plan.inputs.healthCondition;
 var html=day.meals.map(function(mObj,mIdx){
  if(mObj.empty)return '<div class="meal-card"><div class="meal-body"><div class="meal-info"><div class="meal-name">'+esc(mObj.label)+'</div><div class="gt-diet-empty">No meal in the pool passes all your filters for this slot. Nothing forbidden has been added — loosen a filter and regenerate.</div></div></div></div>';
  var s=mObj.selected;
  var alts=mObj.alternatives.length?mObj.alternatives.map((a,aIdx)=>'<div class="swap-option" role="button" tabindex="0" data-gt-swap="'+mIdx+":"+aIdx+'"><div><div class="so-name">'+esc(a.name)+'</div><div class="so-meta">'+a.macros.kcal+" kcal | P:"+a.macros.p+"g C:"+a.macros.c+"g F:"+a.macros.f+"g</div></div></div>").join("")
   :'<p style="font-size:.85rem">No alternatives pass the same filters within ±20% of this slot budget ('+mObj.poolSize+" meals in pool).</p>";
  var med=(STAGE>=8&&health&&health!=="none"&&s.medicalTips.length)?s.medicalTips.map(t=>'<span>'+esc(t.replace("-safe"," friendly (general guidance)"))+"</span>").join(""):"";
  var tags=s.restrictions.map(r=>"<span>"+esc(r)+"</span>").join("");
  var selCuisines=(plan.inputs&&plan.inputs.cuisines)||[];
  if(selCuisines.length&&!cuisineMatch(s,selCuisines))
   tags+="<span>Cuisine fallback — no "+esc(selCuisines.join(" / "))+" option for this slot</span>";
  return '<div class="meal-card"><div class="meal-hdr"><div class="meal-slot">'+esc(mObj.label)+"</div></div>"+
   '<div class="meal-body"><div class="meal-info"><div class="meal-name">'+esc(s.name)+"</div>"+
   '<div class="meal-tags"><span class="tag comp">'+(s.comp==="simple"?"Easy Prep":"Cooking Required")+"</span></div>"+
   '<div class="gt-diet-tags">'+tags+med+"</div>"+
   '<div class="macros-row"><div class="m-pill">'+s.macros.kcal+" <span>kcal</span></div>"+
   '<div class="m-pill">'+s.macros.p+"g <span>Protein</span></div>"+
   '<div class="m-pill">'+s.macros.c+"g <span>Carbs</span></div>"+
   '<div class="m-pill">'+s.macros.f+"g <span>Fat</span></div></div>"+
   "<p>Portion: "+s.multiplier+"× base meal</p>"+
   '<div class="meal-ing"><strong>Ingredients:</strong> '+esc(s.ingredients.join(", "))+"</div>"+
   '<div class="meal-prep"><strong>Directions:</strong> '+esc(s.prep)+"</div></div>"+
   '<button type="button" class="btn-swap" data-gt-toggle-swap="'+mIdx+'">Swap</button></div>'+
   '<div class="swap-area" style="display:none"><div class="swap-title">Alternative Options (same filters)</div>'+alts+"</div></div>";
 }).join("");
 var totals=dayTotals(day.meals),s2=plan.summary;
 html+='<div class="meal-card"><div class="meal-body"><div class="meal-info"><div class="meal-name">Day '+currentDay+" Totals — Actual vs Target</div>"+
  '<div class="macros-row"><div class="m-pill">'+totals.kcal+" <span>kcal (target "+s2.dailyKcal+")</span></div>"+
  '<div class="m-pill">'+totals.p+"g <span>Protein (target "+s2.macros.p+"g)</span></div>"+
  '<div class="m-pill">'+totals.c+"g <span>Carbs (target "+s2.macros.c+"g)</span></div>"+
  '<div class="m-pill">'+totals.f+"g <span>Fat (target "+s2.macros.f+"g)</span></div></div></div></div></div>";
 $("meals-container").innerHTML=html;
 $("meals-container").querySelectorAll("[data-gt-toggle-swap]").forEach(b=>b.addEventListener("click",function(){
  var area=b.closest(".meal-card").querySelector(".swap-area");
  area.style.display=area.style.display==="block"?"none":"block";
 }));
 $("meals-container").querySelectorAll("[data-gt-swap]").forEach(el=>{
  function go(){var parts=el.dataset.gtSwap.split(":");execSwap(+parts[0],+parts[1]);}
  el.addEventListener("click",go);
  el.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});
 });
}
function execSwap(mealIdx,altIdx){
 var day=plan.days.find(d=>d.day===currentDay);
 var mObj=day.meals[mealIdx];
 /* Fix #8: a swap must not put the same meal twice in one day */
 var incoming=mObj.alternatives[altIdx];
 if(incoming&&day.meals.some((m,k)=>k!==mealIdx&&m.selected&&m.selected.mealId===incoming.mealId)){
  note("<strong>Already in today's plan:</strong> "+esc(incoming.name)+" is served in another slot today, so it cannot be swapped in here as well. Pick a different alternative.","");
  return;
 }
 var old=mObj.selected;
 mObj.selected=mObj.alternatives[altIdx];
 mObj.alternatives[altIdx]=old;
 renderDay();renderGrocery();renderAllTotalsNote();persist();
}
function renderAllTotalsNote(){/* totals card re-rendered in renderDay; grocery in renderGrocery */}
function renderGrocery(){
 if(!$("view-grocery"))return;
 var g=buildGrocery();
 var html='<div class="grocery-hdr"><div><h2 style="font-size:1.3rem;font-weight:800">Master Shopping List</h2><p style="font-size:.85rem">Pantry items excluded • '+plan.summary.duration+'-day plan • quantities summed</p></div><button type="button" class="btn-swap" onclick="window.print()">Print</button></div>';
 Object.entries(g).forEach(function(pair){
  if(!pair[1].length)return;
  html+='<div class="g-cat"><div class="g-cat-title">'+esc(pair[0])+'</div><div class="g-items">';
  pair[1].forEach(function(item){
   var key=normalizeName(item.name)+"|"+item.unit;
   var checked=(plan.groceryChecked||[]).includes(key)?" checked":"";
   var qty=item.qty?(" — "+(item.unit==="tbsp"&&item.qty<1?"1/2":Math.round(item.qty*100)/100)+" "+item.unit):" — as needed";
   html+='<label class="g-item"><input type="checkbox" data-gt-grocery="'+esc(key)+'"'+checked+"> "+esc(item.name)+esc(qty)+"</label>";
  });
  html+="</div></div>";
 });
 $("view-grocery").innerHTML=html;
 $("view-grocery").querySelectorAll("[data-gt-grocery]").forEach(cb=>cb.addEventListener("change",function(){
  plan.groceryChecked=plan.groceryChecked||[];
  if(cb.checked&&!plan.groceryChecked.includes(cb.dataset.gtGrocery))plan.groceryChecked.push(cb.dataset.gtGrocery);
  if(!cb.checked)plan.groceryChecked=plan.groceryChecked.filter(k=>k!==cb.dataset.gtGrocery);
  persist();
 }));
}
function renderWater(){
 var totalMl=Math.round(plan.summary.water*1000);
 var glasses=Math.max(1,Math.round(totalMl/250));
 var glassMl=Math.round(totalMl/glasses);
 var filled=(plan.water&&plan.water["day"+currentDay])||0;
 var wrap=$("water-glasses");if(!wrap)return;
 wrap.innerHTML="";
 for(var i=0;i<glasses;i++){
  var d=document.createElement("button");d.type="button";d.className="glass"+(i<filled?" filled":"");
  d.textContent="💧";d.title=glassMl+" ml";d.setAttribute("aria-label","Glass "+(i+1)+" of "+glasses);
  d.style.minWidth="44px";d.style.minHeight="44px";
  (function(idx){d.addEventListener("click",function(){
   plan.water=plan.water||{};plan.water["day"+currentDay]=idx<filled?idx:idx+1;
   renderWater();persist();
  });})(i);
  wrap.appendChild(d);
 }
 $("water-progress").textContent=filled+" / "+glasses+" glasses consumed ("+Math.min(totalMl,filled*glassMl)+" ml of "+totalMl+" ml target for Day "+currentDay+", "+glassMl+" ml per glass)";
 var reset=document.querySelector(".water-reset");
 if(reset){reset.setAttribute("role","button");reset.setAttribute("tabindex","0");reset.onclick=function(){plan.water["day"+currentDay]=0;renderWater();persist();};}
}
function persist(){
 if(STAGE<10||!plan)return;
 try{localStorage.setItem("gt_diet_plan_v1",JSON.stringify(plan));}catch(e){note("<strong>Could not save plan</strong> — browser storage unavailable or full. The plan above still works.","");}
}
function restore(){
 if(STAGE<10)return false;
 var raw=null;try{raw=localStorage.getItem("gt_diet_plan_v1");}catch(e){}
 if(!raw)return false;
 var p=null;try{p=JSON.parse(raw);}catch(e){return false;}
 if(p&&p.version===2&&Array.isArray(p.days)&&p.summary){
  /* validate mealIds exist; missing -> empty slot honest */
  var ids=new Set(pool().map(m=>m.id));
  p.days.forEach(day=>day.meals.forEach(m=>{if(m.selected&&!ids.has(m.selected.mealId)){m.empty=true;delete m.selected;m.alternatives=[];}}));
  plan=p;applyInputs(p.inputs);renderAll();
  note("<strong>Saved plan restored</strong> from this browser. Day switching, swap, water and grocery ticks all work and keep saving.","gt-diet-ok");
  return true;
 }
 if(p&&(p.v===1||p.activeDashHtml)){
  note("<strong>Old saved plan found.</strong> It was saved as a page snapshot, so swap cannot work on it. Your inputs are kept below — generate again to get a fully working plan. Nothing was deleted.","");
  if(p.profile)applyInputs(p.profile);
  return false;
 }
 return false;
}
function applyInputs(inp){
 if(!inp)return;
 var map={gender:"gender",age:"age",weight_kg:"weight_kg",height_cm:"height_cm",weight_lb:"weight_lb",height_ft:"height_ft",height_in:"height_in",
  activity:"activity",goal:"goal",macroTweak:"macroTweak",customCalories:"customCalories",duration:"duration",mealsPerDay:"mealsPerDay",healthCondition:"healthCondition",pantry:"pantry"};
 Object.keys(map).forEach(k=>{var e=$(map[k]);if(e&&inp[k]!==undefined)e.value=inp[k];});
 [["c-cuisines",inp.cuisines],["c-restrictions",inp.restrictions]].forEach(function(pair){
  if(!Array.isArray(pair[1]))return;
  document.querySelectorAll("#"+pair[0]+" .chip").forEach(c=>{
   var on=pair[1].includes(c.dataset.v);c.classList.toggle("active",on);c.setAttribute("aria-pressed",on?"true":"false");
  });
 });
}
function onGenerate(e){
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 var inp=readInputs();
 var errs=[];
 if(!(inp.age>=10&&inp.age<=100))errs.push("Age must be 10–100.");
 if(!(inp.weightKg>=30&&inp.weightKg<=300))errs.push("Weight must be 30–300 kg (66–661 lb).");
 if(!(inp.heightCm>=100&&inp.heightCm<=250))errs.push("Height must be 100–250 cm.");
 if(inp.customCalories&&(inp.customCalories<800||inp.customCalories>6000))errs.push("Custom calories must be 800–6,000.");
 if(errs.length){note("<strong>Please check:</strong> "+esc(errs.join(" "))+" Blank age/weight/height are never filled with a default.","");return;}
 var t=targetFor(inp);
 if(STAGE>=2&&inp.customCalories&&inp.customCalories<t.floor&&!confirmCustom){
  confirmCustom=true;
  note("<strong>Health warning:</strong> custom target "+fmt(inp.customCalories)+" kcal is below the "+fmt(t.floor)+" kcal/day floor for "+(inp.gender==="female"?"women":"men")+". Click Generate again only if a clinician advised this.","");
  return;
 }
 if(STAGE>=2&&inp.customCalories>4000&&!confirmCustom){
  confirmCustom=true;
  note("<strong>Sanity check:</strong> "+fmt(inp.customCalories)+" kcal/day is very high and portions will be large (multiplier capped at 2×, so some slots may fall short and the day total will say so). Click Generate again to continue.","");
  return;
 }
 confirmCustom=false;
 plan=generate(inp);currentDay=1;plan.currentDay=1;
 renderAll();persist();
 var dash=$("active-dash");if(dash&&STAGE>=8)dash.scrollIntoView({behavior:"smooth",block:"start"});
}
function inject(){
 var btn=$("btn-generate");if(!btn||btn.dataset.gtDiet)return;
 btn.dataset.gtDiet=String(STAGE);
 if(STAGE>=3){
  var act=$("activity");
  if(act&&![...act.options].some(o=>o.value==="athlete")){
   var o=document.createElement("option");o.value="athlete";o.textContent="Athlete (very hard exercise & physical job)";act.appendChild(o);
  }
  var goal=$("goal"),cur=goal.value;
  goal.innerHTML='<option value="extreme">Extreme loss −750 kcal/day</option><option value="safe">Safe loss −500 kcal/day</option><option value="mild">Mild loss −250 kcal/day</option><option value="maintain">Maintain Weight</option><option value="lean">Lean bulk +250 kcal/day</option><option value="bulk">Bulk +500 kcal/day</option>';
  goal.value=({ "weight-loss":"safe","muscle-gain":"bulk"})[cur]||cur||"maintain";
  var mt=$("macroTweak");
  mt.innerHTML='<option value="balanced">Balanced Macros (30/45/25)</option><option value="high-protein">High Protein (40/40/20)</option><option value="low-carb">Low Carb (40/25/35)</option>'+(STAGE>=8?'<option value="keto">Keto-style (25/10/65)</option>':"");
 }
 if(STAGE>=4){
  var cu=$("c-cuisines");
  if(cu&&!cu.querySelector('[data-v="Asian"]')){
   var chip=document.createElement("span");chip.className="chip";chip.dataset.v="Asian";chip.textContent="Asian";cu.appendChild(chip);
  }
 }
 if(STAGE>=8){
  var rc=$("c-restrictions");
  if(rc&&!rc.querySelector('[data-v="no-nuts"]')){
   [["no-nuts","Nut-Free"],["keto","Keto (≤15g carbs/meal)"]].forEach(function(pair){
    var chip=document.createElement("span");chip.className="chip";chip.dataset.v=pair[0];chip.textContent=pair[1];rc.appendChild(chip);
   });
  }
  /* health honest labeling */
  var hc=$("healthCondition");
  if(hc){
   [...hc.options].forEach(function(o){
    if(o.value==="diabetes")o.textContent="Diabetes — lower-sugar/refined-carb options (general guidance)";
    if(o.value==="heart")o.textContent="Heart — lower saturated-fat/fried options (general guidance)";
   });
  }
  document.querySelectorAll(".chip").forEach(function(c){
   c.setAttribute("role","button");c.setAttribute("tabindex","0");
   c.setAttribute("aria-pressed",c.classList.contains("active")?"true":"false");
   c.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();c.click();}});
   c.addEventListener("click",function(){setTimeout(()=>c.setAttribute("aria-pressed",c.classList.contains("active")?"true":"false"),0);});
  });
 }
 btn.addEventListener("click",onGenerate,true);
 var clearBtn=[...document.querySelectorAll("button")].find(b=>/clear plan/i.test(b.textContent));
 if(clearBtn)clearBtn.addEventListener("click",function(e){
  if(!confirm("Clear current plan?")){e.preventDefault();e.stopPropagation();return;}
  plan=null;try{localStorage.removeItem("gt_diet_plan_v1");}catch(err){}
  $("active-dash").style.display="none";$("empty-dash").style.display="block";note("","");
 },true);
 /* view tabs */
 [["tb-plan","plan"],["tb-grocery","grocery"]].forEach(function(pair){
  var b=$(pair[0]);if(!b)return;
  b.addEventListener("click",function(){
   $("view-plan").style.display=pair[1]==="plan"?"block":"none";
   $("view-grocery").style.display=pair[1]==="grocery"?"block":"none";
   if(pair[1]==="grocery")$("view-grocery").classList.add("show");
   $("tb-plan").classList.toggle("active",pair[1]==="plan");
   $("tb-grocery").classList.toggle("active",pair[1]==="grocery");
  },true);
 });
 restore();
}
function tick(){if(slug()==="dietplanner")inject();}
window.addEventListener("hashchange",function(){setTimeout(tick,80);setTimeout(tick,700);});
if(window.MutationObserver){var app=document.getElementById("app");if(app)new MutationObserver(tick).observe(app,{childList:true});}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",tick);else tick();
window.__gtDietEngine={generate:generate,pool:pool,buildGrocery:function(p){var old=plan;plan=p;var g=buildGrocery();plan=old;return g;},
 targetFor:targetFor,hardFilter:hardFilter,cuisineMatch:cuisineMatch,pantryMatch:pantryMatch,scaleIngredient:scaleIngredient,dayTotals:dayTotals};
})();

