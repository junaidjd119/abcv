
  /* Section3: analytics loader removed for offline clone. */

        let consent = null;
        try { consent = localStorage.getItem('cookieConsent'); } catch (e) { /* private mode */ }
        if (consent === 'accepted') {
            gtag('consent', 'update', {
                'ad_storage': 'granted',
                'analytics_storage': 'granted'
            });
        }
    
;

        // Complete Food Database
        const foodDatabase = {
            fruits: [
                { name: "Apple", calories: 52, icon: "🍎" },
                { name: "Banana", calories: 89, icon: "🍌" },
                { name: "Orange", calories: 47, icon: "🍊" },
                { name: "Grapes", calories: 62, icon: "🍇" },
                { name: "Strawberry", calories: 32, icon: "🍓" },
                { name: "Mango", calories: 60, icon: "🥭" },
                { name: "Pineapple", calories: 50, icon: "🍍" },
                { name: "Watermelon", calories: 30, icon: "🍉" },
                { name: "Papaya", calories: 43, icon: "🧡" },
                { name: "Kiwi", calories: 61, icon: "🥝" },
                { name: "Peach", calories: 39, icon: "🍑" },
                { name: "Pear", calories: 57, icon: "🍐" },
                { name: "Cherry", calories: 50, icon: "🍒" },
                { name: "Blueberry", calories: 57, icon: "🔵" },
                { name: "Raspberry", calories: 52, icon: "🔴" },
                { name: "Avocado", calories: 160, icon: "🥑" },
                { name: "Pomegranate", calories: 83, icon: "💖" },
                { name: "Lemon", calories: 29, icon: "🍋" },
                { name: "Coconut", calories: 354, icon: "🥥" },
                { name: "Date", calories: 282, icon: "📅" },
                { name: "Plum", calories: 46, icon: "🍑" },
                { name: "Apricot", calories: 48, icon: "🍑" },
                { name: "Fig", calories: 74, icon: "🍈" },
                { name: "Blackberry", calories: 43, icon: "🍇" },
                { name: "Cranberry", calories: 46, icon: "🍒" },
                { name: "Grapefruit", calories: 42, icon: "🍊" },
                { name: "Melon", calories: 34, icon: "🍈" },
                { name: "Guava", calories: 68, icon: "🍐" },
                { name: "Passion Fruit", calories: 97, icon: "🟡" },
                { name: "Lychee", calories: 66, icon: "🍒" },
                { name: "Dragon Fruit", calories: 60, icon: "🌺" },
                { name: "Jackfruit", calories: 95, icon: "🍈" },
                { name: "Tangerine", calories: 53, icon: "🍊" },
                { name: "Persimmon", calories: 81, icon: "🍅" },
                { name: "Starfruit", calories: 31, icon: "⭐" },
                { name: "Mulberry", calories: 43, icon: "🍇" },
                { name: "Cantaloupe", calories: 34, icon: "🍈" },
                { name: "Olive", calories: 115, icon: "🫒" }
            ],
            vegetables: [
                { name: "Tomato", calories: 18, icon: "🍅" },
                { name: "Potato", calories: 77, icon: "🥔" },
                { name: "Onion", calories: 40, icon: "🧅" },
                { name: "Carrot", calories: 41, icon: "🥕" },
                { name: "Cucumber", calories: 16, icon: "🥒" },
                { name: "Broccoli", calories: 34, icon: "🥦" },
                { name: "Cauliflower", calories: 25, icon: "⚪" },
                { name: "Spinach", calories: 23, icon: "🥬" },
                { name: "Lettuce", calories: 15, icon: "🥗" },
                { name: "Capsicum", calories: 31, icon: "🫑" },
                { name: "Eggplant", calories: 25, icon: "🍆" },
                { name: "Cabbage", calories: 25, icon: "🥬" },
                { name: "Peas", calories: 81, icon: "🟢" },
                { name: "Corn", calories: 86, icon: "🌽" },
                { name: "Mushroom", calories: 22, icon: "🍄" },
                { name: "Garlic", calories: 149, icon: "🧄" },
                { name: "Ginger", calories: 80, icon: "🫚" },
                { name: "Beetroot", calories: 43, icon: "🔴" },
                { name: "Radish", calories: 16, icon: "⚪" },
                { name: "Pumpkin", calories: 26, icon: "🎃" },
                { name: "Zucchini", calories: 17, icon: "🥒" },
                { name: "Celery", calories: 16, icon: "🥬" },
                { name: "Asparagus", calories: 20, icon: "🌿" },
                { name: "Sweet Potato", calories: 86, icon: "🍠" },
                { name: "Brussels Sprouts", calories: 43, icon: "🥦" },
                { name: "Artichoke", calories: 47, icon: "🌱" },
                { name: "Leek", calories: 61, icon: "🧅" },
                { name: "Okra", calories: 33, icon: "🥒" },
                { name: "Green Bean", calories: 31, icon: "🟢" },
                { name: "Turnip", calories: 28, icon: "⚪" },
                { name: "Parsnip", calories: 75, icon: "🥕" },
                { name: "Squash", calories: 16, icon: "🎃" },
                { name: "Bok Choy", calories: 13, icon: "🥬" },
                { name: "Kale", calories: 35, icon: "🥬" },
                { name: "Swiss Chard", calories: 19, icon: "🥬" }
            ],
            proteins: [
                { name: "Chicken Breast", calories: 165, icon: "🍗" },
                { name: "Beef", calories: 250, icon: "🥩" },
                { name: "Pork", calories: 242, icon: "🥓" },
                { name: "Fish", calories: 206, icon: "🐟" },
                { name: "Egg", calories: 155, icon: "🥚" },
                { name: "Shrimp", calories: 106, icon: "🍤" },
                { name: "Turkey", calories: 135, icon: "🦃" },
                { name: "Lamb", calories: 294, icon: "🐑" },
                { name: "Tofu", calories: 76, icon: "🧈" },
                { name: "Lentils", calories: 116, icon: "🫘" },
                { name: "Chickpeas", calories: 364, icon: "🫛" },
                { name: "Black Beans", calories: 132, icon: "⚫" },
                { name: "Almonds", calories: 579, icon: "🌰" },
                { name: "Peanuts", calories: 567, icon: "🥜" },
                { name: "Walnuts", calories: 654, icon: "🌰" },
                { name: "Cashews", calories: 553, icon: "🥜" },
                { name: "Sunflower Seeds", calories: 584, icon: "🌻" },
                { name: "Pistachios", calories: 560, icon: "🥜" },
                { name: "Cheese", calories: 402, icon: "🧀" },
                { name: "Yogurt", calories: 59, icon: "🥛" },
                { name: "Salmon", calories: 208, icon: "🐟" },
                { name: "Tuna", calories: 132, icon: "🐡" },
                { name: "Seitan", calories: 370, icon: "🍞" },
                { name: "Tempeh", calories: 193, icon: "🧈" },
                { name: "Edamame", calories: 121, icon: "🟢" },
                { name: "Chia Seeds", calories: 486, icon: "⚫" },
                { name: "Flaxseeds", calories: 534, icon: "🟤" },
                { name: "Pumpkin Seeds", calories: 559, icon: "🎃" },
                { name: "Macadamia Nuts", calories: 718, icon: "🌰" },
                { name: "Pecan", calories: 691, icon: "🌰" },
                { name: "Brazil Nuts", calories: 656, icon: "🌰" },
                { name: "Pine Nuts", calories: 673, icon: "🌰" }
            ],
            grains: [
                { name: "White Rice", calories: 130, icon: "🍚" },
                { name: "Brown Rice", calories: 112, icon: "🍘" },
                { name: "Whole Wheat Bread", calories: 247, icon: "🍞" },
                { name: "White Bread", calories: 265, icon: "🍞" },
                { name: "Oats", calories: 389, icon: "🥣" },
                { name: "Quinoa", calories: 120, icon: "🌾" },
                { name: "Pasta", calories: 131, icon: "🍝" },
                { name: "Barley", calories: 354, icon: "🌾" },
                { name: "Millet", calories: 378, icon: "🌾" },
                { name: "Cornflakes", calories: 357, icon: "🌽" },
                { name: "Wheat Flour", calories: 364, icon: "🌾" },
                { name: "Bagel", calories: 250, icon: "🥯" },
                { name: "Croissant", calories: 406, icon: "🥐" },
                { name: "Tortilla", calories: 298, icon: "🌯" },
                { name: "Pancake", calories: 227, icon: "🥞" },
                { name: "Bun", calories: 240, icon: "🍔" },
                { name: "Muffin", calories: 375, icon: "🧁" },
                { name: "Donut", calories: 452, icon: "🍩" },
                { name: "Biscuit", calories: 353, icon: "🍪" },
                { name: "Cracker", calories: 502, icon: "🍘" },
                { name: "Rye Bread", calories: 259, icon: "🍞" },
                { name: "Sourdough Bread", calories: 289, icon: "🍞" },
                { name: "Pita Bread", calories: 275, icon: "🥙" },
                { name: "Couscous", calories: 112, icon: "🍚" },
                { name: "Bulgur", calories: 83, icon: "🌾" },
                { name: "Buckwheat", calories: 343, icon: "🌾" },
                { name: "Granola", calories: 471, icon: "🥣" }
            ],
            dairy: [
                { name: "Milk", calories: 42, icon: "🥛" },
                { name: "Butter", calories: 717, icon: "🧈" },
                { name: "Cheddar Cheese", calories: 402, icon: "🧀" },
                { name: "Mozzarella", calories: 280, icon: "🧀" },
                { name: "Cream", calories: 340, icon: "🥛" },
                { name: "Ice Cream", calories: 207, icon: "🍦" },
                { name: "Ghee", calories: 900, icon: "🧈" },
                { name: "Paneer", calories: 265, icon: "🧀" },
                { name: "Condensed Milk", calories: 321, icon: "🥫" },
                { name: "Whipped Cream", calories: 257, icon: "🍰" },
                { name: "Sour Cream", calories: 214, icon: "🥛" },
                { name: "Cream Cheese", calories: 342, icon: "🧀" },
                { name: "Greek Yogurt", calories: 59, icon: "🥛" },
                { name: "Buttermilk", calories: 40, icon: "🥛" },
                { name: "Custard", calories: 122, icon: "🍮" },
                { name: "Pudding", calories: 120, icon: "🍮" },
                { name: "Milkshake", calories: 113, icon: "🥤" },
                { name: "Yogurt Drink", calories: 54, icon: "🧃" },
                { name: "Cottage Cheese", calories: 98, icon: "🧀" },
                { name: "Ricotta", calories: 174, icon: "🧀" },
                { name: "Evaporated Milk", calories: 134, icon: "🥛" },
                { name: "Gouda", calories: 356, icon: "🧀" },
                { name: "Brie", calories: 334, icon: "🧀" },
                { name: "Parmesan", calories: 431, icon: "🧀" },
                { name: "Swiss Cheese", calories: 393, icon: "🧀" },
                { name: "Feta", calories: 264, icon: "🧀" },
                { name: "Blue Cheese", calories: 353, icon: "🧀" },
                { name: "Goat Cheese", calories: 364, icon: "🧀" },
                { name: "Kefir", calories: 60, icon: "🥛" }
            ],
            bakery: [
                { name: "Chocolate Cake", calories: 371, icon: "🍰" },
                { name: "Vanilla Cake", calories: 340, icon: "🧁" },
                { name: "Cupcake", calories: 305, icon: "🧁" },
                { name: "Brownie", calories: 466, icon: "🟫" },
                { name: "Apple Pie", calories: 237, icon: "🥧" },
                { name: "Cheesecake", calories: 321, icon: "🍰" },
                { name: "Chocolate Chip Cookie", calories: 488, icon: "🍪" },
                { name: "Croissant", calories: 406, icon: "🥐" },
                { name: "Danish Pastry", calories: 353, icon: "🥐" },
                { name: "Eclair", calories: 262, icon: "🍩" },
                { name: "Donut", calories: 452, icon: "🍩" },
                { name: "Muffin", calories: 375, icon: "🧁" },
                { name: "Scone", calories: 381, icon: "🥯" },
                { name: "Bagel", calories: 250, icon: "🥯" },
                { name: "Pretzel", calories: 384, icon: "🥨" },
                { name: "Garlic Bread", calories: 350, icon: "🍞" },
                { name: "Pizza Slice", calories: 285, icon: "🍕" },
                { name: "Burger Bun", calories: 240, icon: "🍔" },
                { name: "Hot Dog Bun", calories: 250, icon: "🌭" },
                { name: "Sandwich Bread", calories: 265, icon: "🥪" },
                { name: "Waffle", calories: 291, icon: "🧇" },
                { name: "Cinnamon Roll", calories: 423, icon: "🥮" },
                { name: "Macaron", calories: 469, icon: "🍡" },
                { name: "Puff Pastry", calories: 558, icon: "🥐" },
                { name: "Shortbread", calories: 502, icon: "🍪" },
                { name: "Fruit Cake", calories: 324, icon: "🥮" }
            ],
            beverages: [
                { name: "Orange Juice", calories: 45, icon: "🧃" },
                { name: "Apple Juice", calories: 46, icon: "🧃" },
                { name: "Coca Cola", calories: 42, icon: "🥤" },
                { name: "Pepsi", calories: 41, icon: "🥤" },
                { name: "Coffee", calories: 2, icon: "☕" },
                { name: "Tea", calories: 1, icon: "🍵" },
                { name: "Milk Tea", calories: 30, icon: "🧋" },
                { name: "Lemonade", calories: 40, icon: "🍋" },
                { name: "Beer", calories: 43, icon: "🍺" },
                { name: "Wine", calories: 83, icon: "🍷" },
                { name: "Whiskey", calories: 250, icon: "🥃" },
                { name: "Vodka", calories: 231, icon: "🍸" },
                { name: "Smoothie", calories: 37, icon: "🥤" },
                { name: "Energy Drink", calories: 45, icon: "⚡" },
                { name: "Coconut Water", calories: 19, icon: "🥥" },
                { name: "Soda Water", calories: 0, icon: "💧" },
                { name: "Tomato Juice", calories: 17, icon: "🍅" },
                { name: "Carrot Juice", calories: 40, icon: "🥕" },
                { name: "Soy Milk", calories: 54, icon: "🥛" },
                { name: "Almond Milk", calories: 17, icon: "🥛" },
                { name: "Green Tea", calories: 1, icon: "🍵" },
                { name: "Iced Tea", calories: 29, icon: "🧋" },
                { name: "Latte", calories: 42, icon: "☕" },
                { name: "Cappuccino", calories: 34, icon: "☕" },
                { name: "Espresso", calories: 9, icon: "☕" },
                { name: "Hot Chocolate", calories: 77, icon: "☕" },
                { name: "Pineapple Juice", calories: 53, icon: "🧃" },
                { name: "Grape Juice", calories: 60, icon: "🧃" }
            ],
            snacks: [
                { name: "Potato Chips", calories: 536, icon: "🥔" },
                { name: "Popcorn", calories: 387, icon: "🍿" },
                { name: "Pretzels", calories: 384, icon: "🥨" },
                { name: "Crackers", calories: 502, icon: "🍘" },
                { name: "Peanuts", calories: 567, icon: "🥜" },
                { name: "Trail Mix", calories: 462, icon: "🥜" },
                { name: "Granola Bar", calories: 471, icon: "🍫" },
                { name: "Chocolate Bar", calories: 546, icon: "🍫" },
                { name: "Candy", calories: 394, icon: "🍬" },
                { name: "Gum", calories: 360, icon: "🍬" },
                { name: "Marshmallow", calories: 318, icon: "🍥" },
                { name: "Beef Jerky", calories: 410, icon: "🥩" },
                { name: "Sausage", calories: 301, icon: "🌭" },
                { name: "Samosas", calories: 307, icon: "🥟" },
                { name: "Spring Roll", calories: 220, icon: "🌯" },
                { name: "Nachos", calories: 366, icon: "🌮" },
                { name: "Cheese Puffs", calories: 567, icon: "🧀" },
                { name: "Tortilla Chips", calories: 465, icon: "🌮" },
                { name: "Pork Rinds", calories: 544, icon: "🥓" },
                { name: "Seeds Mix", calories: 584, icon: "🌻" },
                { name: "Pita Chips", calories: 461, icon: "🍘" },
                { name: "Rice Cakes", calories: 387, icon: "🍘" },
                { name: "Mixed Nuts", calories: 607, icon: "🥜" },
                { name: "Dried Figs", calories: 249, icon: "🍈" },
                { name: "Raisins", calories: 299, icon: "🍇" },
                { name: "Jelly Beans", calories: 375, icon: "🍬" }
            ]
        };

        let selectedFoods = [];
        let selectedFoodNames = new Set();

        document.addEventListener('DOMContentLoaded', function () {
            renderAllFoods();
            setupSearch();
            updateCalculatorDisplay();
        });

        function renderAllFoods() {
            Object.keys(foodDatabase).forEach(category => {
                renderFoodGrid(category, foodDatabase[category]);
            });
        }

        function renderFoodGrid(category, foods) {
            const grid = document.getElementById(`${category}-grid`);
            grid.innerHTML = foods.map(food => createFoodCard(food)).join('');
        }

        function createFoodCard(food) {
            const isSelected = selectedFoodNames.has(food.name);
            const selectedClass = isSelected ? 'selected' : '';

            return `
                <div class="col-4 mb-3 food-item" data-name="${food.name.toLowerCase()}">
                    <div class="food-card ${selectedClass}" onclick="toggleFoodSelection('${food.name}', ${food.calories})" role="button" tabindex="0">
                        <div class="food-icon">${food.icon}</div>
                        <div class="food-name">${food.name}</div>
                        <div class="food-calories">${food.calories}</div>
                        <div class="calories-label">calories per 100g</div>
                    </div>
                </div>
            `;
        }

        function toggleFoodSelection(name, caloriesPer100g) {
            const defaultQuantity = parseInt(document.getElementById('defaultQuantity').value) || 100;
            const totalCalories = (caloriesPer100g * defaultQuantity) / 100;

            if (selectedFoodNames.has(name)) {
                selectedFoodNames.delete(name);
                selectedFoods = selectedFoods.filter(item => item.name !== name);
                showToast(`${name} removed from selection`, 'info');
            } else {
                selectedFoodNames.add(name);
                selectedFoods.push({
                    name: name,
                    calories: totalCalories,
                    quantity: defaultQuantity,
                    caloriesPer100g: caloriesPer100g,
                    totalCalories: totalCalories
                });

                const counter = document.getElementById('selectionCounter');
                counter.classList.add('pulse');
                setTimeout(() => counter.classList.remove('pulse'), 500);

                showToast(`${name} added with ${defaultQuantity}g`, 'success');
            }

            updateFoodCards();
            updateCalculatorDisplay();
            updateSelectionCounter();
        }

        function updateFoodCards() {
            Object.keys(foodDatabase).forEach(category => {
                const grid = document.getElementById(`${category}-grid`);
                const foods = foodDatabase[category];

                grid.innerHTML = foods.map(food => {
                    const isSelected = selectedFoodNames.has(food.name);
                    const selectedClass = isSelected ? 'selected' : '';

                    return `
                        <div class="col-4 mb-3 food-item" data-name="${food.name.toLowerCase()}">
                            <div class="food-card ${selectedClass}" onclick="toggleFoodSelection('${food.name}', ${food.calories})" role="button" tabindex="0">
                                <div class="food-icon">${food.icon}</div>
                                <div class="food-name">${food.name}</div>
                                <div class="food-calories">${food.calories}</div>
                                <div class="calories-label">calories per 100g</div>
                            </div>
                        </div>
                    `;
                }).join('');
            });
        }

        function updateCalculatorDisplay() {
            const selectedFoodsDiv = document.getElementById('selectedFoods');
            const totalCaloriesDiv = document.getElementById('totalCalories');
            const foodCountBadge = document.getElementById('foodCount');
            const avgCaloriesBadge = document.getElementById('avgCalories');
            const selectedCountDisplay = document.getElementById('selectedCountDisplay');
            const totalWeightBadge = document.getElementById('totalWeight');

            if (selectedFoods.length === 0) {
                selectedFoodsDiv.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-utensils" aria-hidden="true"></i>
                        <p>No foods selected yet</p>
                        <small class="text-muted">Click on food items to add them here</small>
                    </div>
                `;
                totalCaloriesDiv.textContent = '0';
                foodCountBadge.textContent = '0 Foods';
                avgCaloriesBadge.textContent = '0 Avg';
                selectedCountDisplay.textContent = '0';
                totalWeightBadge.textContent = '0g';
                return;
            }

            const totalCalories = selectedFoods.reduce((sum, food) => sum + food.totalCalories, 0);
            const totalWeight = selectedFoods.reduce((sum, food) => sum + food.quantity, 0);
            const avgCalories = totalCalories / selectedFoods.length;

            selectedFoodsDiv.innerHTML = selectedFoods.map((food, index) => `
                <div class="added-food-item">
                    <div class="item-details">
                        <div class="item-name">${food.name}</div>
                        <div class="item-calories">${food.caloriesPer100g} cal per 100g</div>
                        
                        <div class="quantity-control">
                            <button class="quantity-btn" onclick="changeQuantity(${index}, -10)" aria-label="Decrease quantity">-</button>
                            <input aria-label="Quantity for ${food.name}" type="number" class="form-control" 
                                   value="${food.quantity}" min="1" 
                                   onchange="updateItemQuantity(${index}, this.value)"
                                   oninput="updateItemQuantity(${index}, this.value)">
                            <span>g</span>
                            <button class="quantity-btn" onclick="changeQuantity(${index}, 10)" aria-label="Increase quantity">+</button>
                        </div>
                        
                        <div class="item-calories">
                            ${food.quantity}g × ${food.caloriesPer100g} cal = 
                            <strong>${food.totalCalories.toFixed(1)} cal</strong>
                        </div>
                    </div>
                    <div>
                        <div class="item-total">${food.totalCalories.toFixed(1)} cal</div>
                        <button class="btn btn-sm btn-danger mt-2" onclick="removeSelectedFood(${index})" aria-label="Remove ${food.name}">
                            <i class="fas fa-times" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>
            `).join('');

            totalCaloriesDiv.textContent = totalCalories.toFixed(1);
            foodCountBadge.textContent = `${selectedFoods.length} Foods`;
            avgCaloriesBadge.textContent = `${avgCalories.toFixed(1)} Avg`;
            selectedCountDisplay.textContent = selectedFoods.length;
            totalWeightBadge.textContent = `${totalWeight}g`;
        }

        function changeQuantity(index, amount) {
            const food = selectedFoods[index];
            const newQuantity = Math.max(1, food.quantity + amount);
            updateItemQuantity(index, newQuantity);
        }

        function updateItemQuantity(index, newQuantity) {
            newQuantity = parseInt(newQuantity) || 1;
            if (newQuantity < 1) newQuantity = 1;

            const food = selectedFoods[index];
            food.quantity = newQuantity;
            food.totalCalories = (food.caloriesPer100g * newQuantity) / 100;

            updateCalculatorDisplay();
        }

        function removeSelectedFood(index) {
            const removedFood = selectedFoods[index];
            selectedFoods.splice(index, 1);
            selectedFoodNames.delete(removedFood.name);

            updateFoodCards();
            updateCalculatorDisplay();
            updateSelectionCounter();
            showToast(`${removedFood.name} removed`, 'warning');
        }

        function clearCalculator() {
            if (selectedFoods.length === 0) {
                showToast('No items to clear', 'info');
                return;
            }

            if (confirm('Are you sure you want to clear all selected items?')) {
                selectedFoodNames.clear();
                selectedFoods = [];
                updateFoodCards();
                updateCalculatorDisplay();
                updateSelectionCounter();
                showToast('All items cleared', 'success');
            }
        }

        function showToast(message, type = 'success') {
            const toast = document.getElementById('addToast');
            const icon = type === 'success' ? 'fa-check-circle' :
                type === 'info' ? 'fa-info-circle' :
                    type === 'warning' ? 'fa-exclamation-circle' : 'fa-check-circle';

            if (toast.timeoutId) {
                clearTimeout(toast.timeoutId);
            }

            toast.innerHTML = `
                <i class="fas ${icon}" aria-hidden="true"></i>
                <div>${message}</div>
            `;
            toast.style.background = type === 'success' ? 'linear-gradient(135deg, #00802F 0%, #007A33 100%)' :
                type === 'info' ? 'linear-gradient(135deg, #2B6CB0 0%, #2F6BAC 100%)' :
                    type === 'warning' ? 'linear-gradient(135deg, #A35F00 0%, #9C6500 100%)' :
                        'linear-gradient(135deg, #00802F 0%, #007A33 100%)';

            toast.classList.remove('hide');
            toast.classList.add('show');

            toast.timeoutId = setTimeout(() => {
                toast.classList.remove('show');
                toast.classList.add('hide');
                setTimeout(() => {
                    toast.innerHTML = '';
                    toast.classList.remove('hide');
                }, 400);
            }, 2500);
        }

        function updateSelectionCounter() {
            const counter = document.getElementById('selectionCounter');
            const counterNumber = document.getElementById('counterNumber');
            counterNumber.textContent = selectedFoods.length;

            if (selectedFoods.length > 0) {
                counter.style.display = 'flex';
            } else {
                counter.style.display = 'none';
            }
        }

        function scrollToCalculator() {
            document.querySelector('.calculator-section').scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }

        function exportToPDF() {
            if (selectedFoods.length === 0) {
                showToast('No items to export', 'info');
                return;
            }

            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();

            doc.setProperties({
                title: 'Nutrition Calculator Report',
                subject: 'Food and Calorie Calculation',
                author: 'Nutrition Station'
            });

            doc.setFontSize(24);
            doc.setTextColor(74, 144, 226);
            doc.text('Nutrition Calculator Report', 105, 25, null, null, 'center');

            doc.setFontSize(12);
            doc.setTextColor(100, 100, 100);
            doc.text(`Date: ${new Date().toLocaleDateString()}`, 105, 35, null, null, 'center');
            doc.text(`Time: ${new Date().toLocaleTimeString()}`, 105, 42, null, null, 'center');

            const totalCalories = selectedFoods.reduce((sum, food) => sum + food.totalCalories, 0);
            const totalWeight = selectedFoods.reduce((sum, food) => sum + food.quantity, 0);
            const avgCalories = totalCalories / selectedFoods.length;

            doc.setFontSize(14);
            doc.setTextColor(0, 0, 0);
            doc.text('Summary:', 20, 60);

            doc.setFontSize(12);
            doc.text(`Total Items: ${selectedFoods.length}`, 20, 70);
            doc.text(`Total Weight: ${totalWeight}g`, 20, 78);
            doc.text(`Total Calories: ${totalCalories.toFixed(1)} cal`, 20, 86);
            doc.text(`Average per Item: ${avgCalories.toFixed(1)} cal`, 20, 94);

            doc.setFontSize(12);
            doc.setTextColor(255, 107, 0);
            doc.text('Food Item', 20, 115);
            doc.text('Quantity', 80, 115);
            doc.text('Cal/100g', 110, 115);
            doc.text('Total Cal', 140, 115);

            doc.setDrawColor(200, 200, 200);
            doc.line(20, 117, 190, 117);

            let y = 130;
            doc.setFontSize(10);
            doc.setTextColor(0, 0, 0);

            selectedFoods.forEach((item, index) => {
                if (y > 270) {
                    doc.addPage();
                    y = 20;
                    doc.setFontSize(12);
                    doc.setTextColor(255, 107, 0);
                    doc.text('Food Item', 20, y);
                    doc.text('Quantity', 80, y);
                    doc.text('Cal/100g', 110, y);
                    doc.text('Total Cal', 140, y);
                    doc.line(20, y + 2, 190, y + 2);
                    y += 20;
                    doc.setFontSize(10);
                    doc.setTextColor(0, 0, 0);
                }

                doc.text(item.name, 20, y);
                doc.text(`${item.quantity}g`, 80, y);
                doc.text(`${item.caloriesPer100g}`, 110, y);
                doc.text(item.totalCalories.toFixed(1), 140, y);
                y += 10;
            });

            const pageCount = doc.internal.getNumberOfPages();
            for (let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                doc.setFontSize(8);
                doc.setTextColor(150, 150, 150);
                doc.text(`Page ${i} of ${pageCount}`, 105, 290, null, null, 'center');
                doc.text('Generated by Nutrition Station', 105, 295, null, null, 'center');
            }

            doc.save(`nutrition-report-${new Date().toISOString().slice(0, 10)}.pdf`);
            showToast('Report exported as PDF', 'success');
        }

        function setupSearch() {
            const searchInput = document.getElementById('searchInput');

            searchInput.addEventListener('input', function (e) {
                const searchTerm = e.target.value.toLowerCase();
                filterFoods(searchTerm);
            });
        }

        function filterFoods(searchTerm) {
            const allFoodItems = document.querySelectorAll('.food-item');
            const allPanes = document.querySelectorAll('.tab-pane');
            const tabButtons = document.querySelectorAll('.nav-tabs .nav-link');

            if (searchTerm.length > 0) {
                allFoodItems.forEach(item => {
                    const foodName = item.getAttribute('data-name');
                    item.style.display = foodName.includes(searchTerm) ? 'block' : 'none';
                });

                allPanes.forEach(pane => {
                    const hasVisibleItems = Array.from(pane.querySelectorAll('.food-item')).some(
                        item => item.style.display !== 'none'
                    );

                    if (hasVisibleItems) {
                        pane.style.display = 'block';
                        pane.classList.add('show', 'active');
                    } else {
                        pane.style.display = 'none';
                        pane.classList.remove('show', 'active');
                    }
                });

                tabButtons.forEach(button => button.classList.remove('active'));

            } else {
                allFoodItems.forEach(item => {
                    item.style.display = 'block';
                });

                allPanes.forEach(pane => {
                    pane.style.display = '';
                    pane.classList.remove('show', 'active');
                });

                tabButtons.forEach(button => button.classList.remove('active'));

                document.querySelector('#fruits').classList.add('show', 'active');
                document.querySelector('[data-bs-target="#fruits"]').classList.add('active');
            }
        }
    
;

/* GymTranning Nutrition v4 — interactive macro plate (no deps, no network).
   Updates donut chart, bars, grams and the CSS-3D plate from goal presets
   + calorie slider. Pointer tilt only on hover-capable, motion-ok devices. */
(function () {
  "use strict";
  var widget = document.querySelector(".nv-widget");
  if (!widget || widget.dataset.nvReady) return;
  widget.dataset.nvReady = "1";
  var range = widget.querySelector("#nv-kcal-range");
  var presets = Array.prototype.slice.call(widget.querySelectorAll(".nv-preset"));
  var plate = widget.querySelector('[data-nv="plate"]');
  var plateWrap = widget.querySelector('[data-nv="plate-wrap"]');
  var CIRC = 2 * Math.PI * 78; /* donut r=78 */
  var split = { p: 25, c: 45, f: 30 };
  function el(name) { return widget.querySelector('[data-nv="' + name + '"]'); }
  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function render() {
    var kcal = parseInt(range.value, 10) || 2000;
    var grams = { p: kcal * split.p / 100 / 4, c: kcal * split.c / 100 / 4, f: kcal * split.f / 100 / 9 };
    el("kcal").textContent = fmt(kcal);
    el("kcal-center").textContent = fmt(kcal);
    var offset = 0;
    ["p", "c", "f"].forEach(function (k) {
      var pct = split[k];
      el("g-" + k).textContent = fmt(grams[k]) + " g";
      el("pct-" + k).textContent = pct + "%";
      el("bar-" + k).style.width = pct + "%";
      var seg = el("seg-" + k), len = Math.max(0, CIRC * pct / 100 - 3);
      seg.style.strokeDasharray = len + " " + (CIRC - len);
      seg.style.strokeDashoffset = String(-offset);
      offset += CIRC * pct / 100;
    });
    plate.style.setProperty("--nv-p", split.p + "%");
    plate.style.setProperty("--nv-c", split.c + "%");
    range.setAttribute("aria-valuetext", fmt(kcal) + " kilocalories per day, protein " +
      fmt(grams.p) + " grams, carbs " + fmt(grams.c) + " grams, fat " + fmt(grams.f) + " grams");
  }
  presets.forEach(function (btn) {
    btn.addEventListener("click", function () {
      presets.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      split = { p: +btn.dataset.p, c: +btn.dataset.c, f: +btn.dataset.f };
      render();
    });
  });
  range.addEventListener("input", render);
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!reduced && canHover && plateWrap) {
    var stage = widget.querySelector(".nv-stage");
    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      plateWrap.style.setProperty("--nv-ry", (px * 16).toFixed(2) + "deg");
      plateWrap.style.setProperty("--nv-rx", (-py * 10).toFixed(2) + "deg");
    });
    stage.addEventListener("pointerleave", function () {
      plateWrap.style.setProperty("--nv-ry", "0deg");
      plateWrap.style.setProperty("--nv-rx", "0deg");
    });
  }
  render();
})();

