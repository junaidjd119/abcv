
/* Section 3 — Nutrition shell engine (stage 10)
   Single source foods with stable ids + basis. Plate is a day plate with
   daily-reset prompt (decision). Count: 241 entries, 241 unique names (5 former duplicates category-labelled). */
(function(){
"use strict";
var STAGE=10;
if(window.__gtNut)return;window.__gtNut=STAGE;
var FOODS=[{"category": "fruits", "name": "Apple", "kcal": 52, "icon": "\ud83c\udf4e", "macros": [0.3, 14, 0.2], "id": "fruits-apple", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Banana", "kcal": 89, "icon": "\ud83c\udf4c", "macros": [1.1, 23, 0.3], "id": "fruits-banana", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Orange", "kcal": 47, "icon": "\ud83c\udf4a", "macros": [0.9, 12, 0.1], "id": "fruits-orange", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Grapes", "kcal": 62, "icon": "\ud83c\udf47", "macros": [0.7, 18, 0.2], "id": "fruits-grapes", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Strawberry", "kcal": 32, "icon": "\ud83c\udf53", "macros": [0.7, 7.7, 0.3], "id": "fruits-strawberry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Mango", "kcal": 60, "icon": "\ud83e\udd6d", "macros": [0.8, 15, 0.4], "id": "fruits-mango", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Pineapple", "kcal": 50, "icon": "\ud83c\udf4d", "macros": [0.5, 13, 0.1], "id": "fruits-pineapple", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Watermelon", "kcal": 30, "icon": "\ud83c\udf49", "macros": [0.6, 7.6, 0.2], "id": "fruits-watermelon", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Papaya", "kcal": 43, "icon": "\ud83e\udde1", "macros": [0.5, 11, 0.3], "id": "fruits-papaya", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Kiwi", "kcal": 61, "icon": "\ud83e\udd5d", "macros": [1.1, 15, 0.5], "id": "fruits-kiwi", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Peach", "kcal": 39, "icon": "\ud83c\udf51", "macros": [0.9, 10, 0.3], "id": "fruits-peach", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Pear", "kcal": 57, "icon": "\ud83c\udf50", "macros": [0.4, 15, 0.1], "id": "fruits-pear", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Cherry", "kcal": 50, "icon": "\ud83c\udf52", "macros": [1.1, 12, 0.2], "id": "fruits-cherry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Blueberry", "kcal": 57, "icon": "\ud83d\udd35", "macros": [0.7, 14, 0.3], "id": "fruits-blueberry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Raspberry", "kcal": 52, "icon": "\ud83d\udd34", "macros": [1.2, 12, 0.7], "id": "fruits-raspberry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Avocado", "kcal": 160, "icon": "\ud83e\udd51", "macros": [2, 9, 15], "id": "fruits-avocado", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Pomegranate", "kcal": 83, "icon": "\ud83d\udc96", "macros": [1.7, 19, 1.2], "id": "fruits-pomegranate", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Lemon", "kcal": 29, "icon": "\ud83c\udf4b", "macros": [1.1, 9.3, 0.3], "id": "fruits-lemon", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Coconut", "kcal": 354, "icon": "\ud83e\udd65", "macros": [3.3, 15, 33], "id": "fruits-coconut", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Date", "kcal": 282, "icon": "\ud83d\udcc5", "macros": [2.5, 75, 0.4], "id": "fruits-date", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Plum", "kcal": 46, "icon": "\ud83c\udf51", "macros": [0.7, 11, 0.3], "id": "fruits-plum", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Apricot", "kcal": 48, "icon": "\ud83c\udf51", "macros": [1.4, 11, 0.4], "id": "fruits-apricot", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Fig", "kcal": 74, "icon": "\ud83c\udf48", "macros": [0.8, 19, 0.3], "id": "fruits-fig", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Blackberry", "kcal": 43, "icon": "\ud83c\udf47", "macros": [1.4, 10, 0.5], "id": "fruits-blackberry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Cranberry", "kcal": 46, "icon": "\ud83c\udf52", "macros": [0.5, 12, 0.1], "id": "fruits-cranberry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Grapefruit", "kcal": 42, "icon": "\ud83c\udf4a", "macros": [0.8, 11, 0.1], "id": "fruits-grapefruit", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Melon", "kcal": 34, "icon": "\ud83c\udf48", "macros": [0.8, 8.2, 0.2], "id": "fruits-melon", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Guava", "kcal": 68, "icon": "\ud83c\udf50", "macros": [2.6, 14, 1], "id": "fruits-guava", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Passion Fruit", "kcal": 97, "icon": "\ud83d\udfe1", "macros": [2.2, 23, 0.7], "id": "fruits-passion-fruit", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Lychee", "kcal": 66, "icon": "\ud83c\udf52", "macros": [0.8, 17, 0.4], "id": "fruits-lychee", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Dragon Fruit", "kcal": 60, "icon": "\ud83c\udf3a", "macros": [1.2, 13, 0.4], "id": "fruits-dragon-fruit", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Jackfruit", "kcal": 95, "icon": "\ud83c\udf48", "macros": [1.7, 23, 0.6], "id": "fruits-jackfruit", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Tangerine", "kcal": 53, "icon": "\ud83c\udf4a", "macros": [0.8, 13, 0.3], "id": "fruits-tangerine", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Persimmon", "kcal": 81, "icon": "\ud83c\udf45", "macros": [0.6, 18, 0.2], "id": "fruits-persimmon", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Starfruit", "kcal": 31, "icon": "\u2b50", "macros": [1, 6.7, 0.3], "id": "fruits-starfruit", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Mulberry", "kcal": 43, "icon": "\ud83c\udf47", "macros": [1.4, 10, 0.4], "id": "fruits-mulberry", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Cantaloupe", "kcal": 34, "icon": "\ud83c\udf48", "macros": [0.8, 8.2, 0.2], "id": "fruits-cantaloupe", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "fruits", "name": "Olive", "kcal": 115, "icon": "\ud83e\uded2", "macros": [0.8, 6, 11], "id": "fruits-olive", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Tomato", "kcal": 18, "icon": "\ud83c\udf45", "macros": [0.9, 3.9, 0.2], "id": "vegetables-tomato", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Potato", "kcal": 77, "icon": "\ud83e\udd54", "macros": [2, 17, 0.1], "id": "vegetables-potato", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Onion", "kcal": 40, "icon": "\ud83e\uddc5", "macros": [1.1, 9.3, 0.1], "id": "vegetables-onion", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Carrot", "kcal": 41, "icon": "\ud83e\udd55", "macros": [0.9, 10, 0.2], "id": "vegetables-carrot", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Cucumber", "kcal": 16, "icon": "\ud83e\udd52", "macros": [0.7, 3.6, 0.1], "id": "vegetables-cucumber", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Broccoli", "kcal": 34, "icon": "\ud83e\udd66", "macros": [2.8, 6.6, 0.4], "id": "vegetables-broccoli", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Cauliflower", "kcal": 25, "icon": "\u26aa", "macros": [1.9, 5, 0.3], "id": "vegetables-cauliflower", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Spinach", "kcal": 23, "icon": "\ud83e\udd6c", "macros": [2.9, 3.6, 0.4], "id": "vegetables-spinach", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Lettuce", "kcal": 15, "icon": "\ud83e\udd57", "macros": [1.4, 2.9, 0.2], "id": "vegetables-lettuce", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Capsicum", "kcal": 31, "icon": "\ud83e\uded1", "macros": [1, 6, 0.3], "id": "vegetables-capsicum", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Eggplant", "kcal": 25, "icon": "\ud83c\udf46", "macros": [1, 6, 0.2], "id": "vegetables-eggplant", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Cabbage", "kcal": 25, "icon": "\ud83e\udd6c", "macros": [1.3, 5.8, 0.1], "id": "vegetables-cabbage", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Peas", "kcal": 81, "icon": "\ud83d\udfe2", "macros": [5.4, 14, 0.4], "id": "vegetables-peas", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Corn", "kcal": 86, "icon": "\ud83c\udf3d", "macros": [3.3, 19, 1.4], "id": "vegetables-corn", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Mushroom", "kcal": 22, "icon": "\ud83c\udf44", "macros": [3.1, 3.3, 0.3], "id": "vegetables-mushroom", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Garlic", "kcal": 149, "icon": "\ud83e\uddc4", "macros": [6.4, 33, 0.5], "id": "vegetables-garlic", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Ginger", "kcal": 80, "icon": "\ud83e\udeda", "macros": [1.8, 18, 0.8], "id": "vegetables-ginger", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Beetroot", "kcal": 43, "icon": "\ud83d\udd34", "macros": [1.6, 9.6, 0.2], "id": "vegetables-beetroot", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Radish", "kcal": 16, "icon": "\u26aa", "macros": [0.7, 3.4, 0.1], "id": "vegetables-radish", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Pumpkin", "kcal": 26, "icon": "\ud83c\udf83", "macros": [1, 6.5, 0.1], "id": "vegetables-pumpkin", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Zucchini", "kcal": 17, "icon": "\ud83e\udd52", "macros": [1.2, 3.1, 0.3], "id": "vegetables-zucchini", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Celery", "kcal": 16, "icon": "\ud83e\udd6c", "macros": [0.7, 3, 0.2], "id": "vegetables-celery", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Asparagus", "kcal": 20, "icon": "\ud83c\udf3f", "macros": [2.2, 3.9, 0.1], "id": "vegetables-asparagus", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Sweet Potato", "kcal": 86, "icon": "\ud83c\udf60", "macros": [1.6, 20, 0.1], "id": "vegetables-sweet-potato", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Brussels Sprouts", "kcal": 43, "icon": "\ud83e\udd66", "macros": [3.4, 9, 0.3], "id": "vegetables-brussels-sprouts", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Artichoke", "kcal": 47, "icon": "\ud83c\udf31", "macros": [2.4, 8.5, 0.3], "id": "vegetables-artichoke", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Leek", "kcal": 61, "icon": "\ud83e\uddc5", "macros": [1.5, 14, 0.3], "id": "vegetables-leek", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Okra", "kcal": 33, "icon": "\ud83e\udd52", "macros": [1.9, 7.5, 0.2], "id": "vegetables-okra", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Green Bean", "kcal": 31, "icon": "\ud83d\udfe2", "macros": [1.8, 7, 0.2], "id": "vegetables-green-bean", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Turnip", "kcal": 28, "icon": "\u26aa", "macros": [0.9, 6.4, 0.1], "id": "vegetables-turnip", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Parsnip", "kcal": 75, "icon": "\ud83e\udd55", "macros": [1.2, 18, 0.3], "id": "vegetables-parsnip", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Squash", "kcal": 16, "icon": "\ud83c\udf83", "macros": [1.2, 3.4, 0.2], "id": "vegetables-squash", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Bok Choy", "kcal": 13, "icon": "\ud83e\udd6c", "macros": [1.5, 2.2, 0.2], "id": "vegetables-bok-choy", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Kale", "kcal": 35, "icon": "\ud83e\udd6c", "macros": [2.9, 4.4, 0.4], "id": "vegetables-kale", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "vegetables", "name": "Swiss Chard", "kcal": 19, "icon": "\ud83e\udd6c", "macros": [1.8, 3.7, 0.2], "id": "vegetables-swiss-chard", "basis": "per 100g raw, edible portion", "unit": "g"}, {"category": "proteins", "name": "Chicken Breast", "kcal": 165, "icon": "\ud83c\udf57", "macros": [31, 0, 3.6], "id": "proteins-chicken-breast", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Beef", "kcal": 250, "icon": "\ud83e\udd69", "macros": [26, 0, 15], "id": "proteins-beef", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Pork", "kcal": 242, "icon": "\ud83e\udd53", "macros": [27, 0, 14], "id": "proteins-pork", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Fish", "kcal": 206, "icon": "\ud83d\udc1f", "macros": [22, 0, 12], "id": "proteins-fish", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Egg", "kcal": 155, "icon": "\ud83e\udd5a", "macros": [13, 1.1, 11], "id": "proteins-egg", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Shrimp", "kcal": 106, "icon": "\ud83c\udf64", "macros": [24, 0.2, 0.3], "id": "proteins-shrimp", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Turkey", "kcal": 135, "icon": "\ud83e\udd83", "macros": [29, 0, 3], "id": "proteins-turkey", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Lamb", "kcal": 294, "icon": "\ud83d\udc11", "macros": [25, 0, 21], "id": "proteins-lamb", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Tofu", "kcal": 76, "icon": "\ud83e\uddc8", "macros": [8, 1.9, 4.8], "id": "proteins-tofu", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Lentils", "kcal": 116, "icon": "\ud83e\uded8", "macros": [9, 20, 0.4], "id": "proteins-lentils", "basis": "per 100g cooked", "unit": "g"}, {"category": "proteins", "name": "Chickpeas", "kcal": 364, "icon": "\ud83e\udedb", "macros": [19, 61, 6], "id": "proteins-chickpeas", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "proteins", "name": "Black Beans", "kcal": 132, "icon": "\u26ab", "macros": [8.9, 24, 0.5], "id": "proteins-black-beans", "basis": "per 100g cooked", "unit": "g"}, {"category": "proteins", "name": "Almonds", "kcal": 579, "icon": "\ud83c\udf30", "macros": [21, 22, 50], "id": "proteins-almonds", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Peanuts (Proteins)", "kcal": 567, "icon": "\ud83e\udd5c", "macros": [26, 16, 49], "id": "proteins-peanuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Walnuts", "kcal": 654, "icon": "\ud83c\udf30", "macros": [15, 14, 65], "id": "proteins-walnuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Cashews", "kcal": 553, "icon": "\ud83e\udd5c", "macros": [18, 30, 44], "id": "proteins-cashews", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Sunflower Seeds", "kcal": 584, "icon": "\ud83c\udf3b", "macros": [21, 20, 51], "id": "proteins-sunflower-seeds", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Pistachios", "kcal": 560, "icon": "\ud83e\udd5c", "macros": [20, 28, 45], "id": "proteins-pistachios", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Cheese", "kcal": 402, "icon": "\ud83e\uddc0", "macros": [25, 1.3, 33], "id": "proteins-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Yogurt", "kcal": 59, "icon": "\ud83e\udd5b", "macros": [3.5, 4.7, 3.3], "id": "proteins-yogurt", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Salmon", "kcal": 208, "icon": "\ud83d\udc1f", "macros": [20, 0, 13], "id": "proteins-salmon", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Tuna", "kcal": 132, "icon": "\ud83d\udc21", "macros": [28, 0, 2], "id": "proteins-tuna", "basis": "per 100g cooked, generic cut \u2014 label varies", "unit": "g"}, {"category": "proteins", "name": "Seitan", "kcal": 370, "icon": "\ud83c\udf5e", "macros": [75, 14, 1.9], "id": "proteins-seitan", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "proteins", "name": "Tempeh", "kcal": 193, "icon": "\ud83e\uddc8", "macros": [19, 9, 11], "id": "proteins-tempeh", "basis": "per 100g cooked", "unit": "g"}, {"category": "proteins", "name": "Edamame", "kcal": 121, "icon": "\ud83d\udfe2", "macros": [11, 9, 5], "id": "proteins-edamame", "basis": "per 100g cooked", "unit": "g"}, {"category": "proteins", "name": "Chia Seeds", "kcal": 486, "icon": "\u26ab", "macros": [17, 42, 31], "id": "proteins-chia-seeds", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "proteins", "name": "Flaxseeds", "kcal": 534, "icon": "\ud83d\udfe4", "macros": [18, 29, 42], "id": "proteins-flaxseeds", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "proteins", "name": "Pumpkin Seeds", "kcal": 559, "icon": "\ud83c\udf83", "macros": [30, 11, 49], "id": "proteins-pumpkin-seeds", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Macadamia Nuts", "kcal": 718, "icon": "\ud83c\udf30", "macros": [7.9, 14, 76], "id": "proteins-macadamia-nuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Pecan", "kcal": 691, "icon": "\ud83c\udf30", "macros": [9.2, 14, 72], "id": "proteins-pecan", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Brazil Nuts", "kcal": 656, "icon": "\ud83c\udf30", "macros": [14, 12, 66], "id": "proteins-brazil-nuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "proteins", "name": "Pine Nuts", "kcal": 673, "icon": "\ud83c\udf30", "macros": [14, 13, 68], "id": "proteins-pine-nuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "White Rice", "kcal": 130, "icon": "\ud83c\udf5a", "macros": [2.7, 28, 0.3], "id": "grains-white-rice", "basis": "per 100g cooked", "unit": "g"}, {"category": "grains", "name": "Brown Rice", "kcal": 112, "icon": "\ud83c\udf58", "macros": [2.6, 23, 0.9], "id": "grains-brown-rice", "basis": "per 100g cooked", "unit": "g"}, {"category": "grains", "name": "Whole Wheat Bread", "kcal": 247, "icon": "\ud83c\udf5e", "macros": [13, 41, 3.4], "id": "grains-whole-wheat-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "White Bread", "kcal": 265, "icon": "\ud83c\udf5e", "macros": [9, 49, 3.2], "id": "grains-white-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Oats", "kcal": 389, "icon": "\ud83e\udd63", "macros": [17, 66, 6.9], "id": "grains-oats", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "grains", "name": "Quinoa", "kcal": 120, "icon": "\ud83c\udf3e", "macros": [4.4, 21, 1.9], "id": "grains-quinoa", "basis": "per 100g cooked", "unit": "g"}, {"category": "grains", "name": "Pasta", "kcal": 131, "icon": "\ud83c\udf5d", "macros": [5.8, 25, 1.1], "id": "grains-pasta", "basis": "per 100g cooked", "unit": "g"}, {"category": "grains", "name": "Barley", "kcal": 354, "icon": "\ud83c\udf3e", "macros": [12, 73, 2.3], "id": "grains-barley", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "grains", "name": "Millet", "kcal": 378, "icon": "\ud83c\udf3e", "macros": [11, 73, 4.2], "id": "grains-millet", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "grains", "name": "Cornflakes", "kcal": 357, "icon": "\ud83c\udf3d", "macros": [7.5, 84, 0.9], "id": "grains-cornflakes", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "grains", "name": "Wheat Flour", "kcal": 364, "icon": "\ud83c\udf3e", "macros": [10, 76, 1], "id": "grains-wheat-flour", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "grains", "name": "Bagel (Grains)", "kcal": 250, "icon": "\ud83e\udd6f", "macros": [10, 49, 1.5], "id": "grains-bagel", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Croissant (Grains)", "kcal": 406, "icon": "\ud83e\udd50", "macros": [8.2, 46, 21], "id": "grains-croissant", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Tortilla", "kcal": 298, "icon": "\ud83c\udf2f", "macros": [8.3, 49, 7.7], "id": "grains-tortilla", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Pancake", "kcal": 227, "icon": "\ud83e\udd5e", "macros": [6.4, 28, 9.7], "id": "grains-pancake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Bun", "kcal": 240, "icon": "\ud83c\udf54", "macros": [9, 47, 4], "id": "grains-bun", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Muffin (Grains)", "kcal": 375, "icon": "\ud83e\uddc1", "macros": [6.2, 52, 16], "id": "grains-muffin", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Donut (Grains)", "kcal": 452, "icon": "\ud83c\udf69", "macros": [4.9, 51, 25], "id": "grains-donut", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Biscuit", "kcal": 353, "icon": "\ud83c\udf6a", "macros": [6, 65, 13], "id": "grains-biscuit", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Cracker", "kcal": 502, "icon": "\ud83c\udf58", "macros": [9, 61, 26], "id": "grains-cracker", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Rye Bread", "kcal": 259, "icon": "\ud83c\udf5e", "macros": [8.5, 48, 3.3], "id": "grains-rye-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Sourdough Bread", "kcal": 289, "icon": "\ud83c\udf5e", "macros": [8, 50, 2], "id": "grains-sourdough-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Pita Bread", "kcal": 275, "icon": "\ud83e\udd59", "macros": [9.1, 56, 1.2], "id": "grains-pita-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "grains", "name": "Couscous", "kcal": 112, "icon": "\ud83c\udf5a", "macros": [3.8, 23, 0.2], "id": "grains-couscous", "basis": "per 100g cooked", "unit": "g"}, {"category": "grains", "name": "Bulgur", "kcal": 83, "icon": "\ud83c\udf3e", "macros": [3.1, 19, 0.2], "id": "grains-bulgur", "basis": "per 100g cooked", "unit": "g"}, {"category": "grains", "name": "Buckwheat", "kcal": 343, "icon": "\ud83c\udf3e", "macros": [13, 72, 3.4], "id": "grains-buckwheat", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "grains", "name": "Granola", "kcal": 471, "icon": "\ud83e\udd63", "macros": [9.7, 64, 20], "id": "grains-granola", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "dairy", "name": "Milk", "kcal": 42, "icon": "\ud83e\udd5b", "macros": [3.4, 5, 1], "id": "dairy-milk", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Butter", "kcal": 717, "icon": "\ud83e\uddc8", "macros": [0.9, 0.1, 81], "id": "dairy-butter", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Cheddar Cheese", "kcal": 402, "icon": "\ud83e\uddc0", "macros": [25, 1.3, 33], "id": "dairy-cheddar-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Mozzarella", "kcal": 280, "icon": "\ud83e\uddc0", "macros": [22, 2.2, 22], "id": "dairy-mozzarella", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Cream", "kcal": 340, "icon": "\ud83e\udd5b", "macros": [2.1, 2.8, 36], "id": "dairy-cream", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Ice Cream", "kcal": 207, "icon": "\ud83c\udf66", "macros": [3.5, 24, 11], "id": "dairy-ice-cream", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Ghee", "kcal": 900, "icon": "\ud83e\uddc8", "macros": [0, 0, 100], "id": "dairy-ghee", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Paneer", "kcal": 265, "icon": "\ud83e\uddc0", "macros": [18, 3.6, 20], "id": "dairy-paneer", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Condensed Milk", "kcal": 321, "icon": "\ud83e\udd6b", "macros": [7.9, 54, 8.7], "id": "dairy-condensed-milk", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Whipped Cream", "kcal": 257, "icon": "\ud83c\udf70", "macros": [3.2, 12.5, 22], "id": "dairy-whipped-cream", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Sour Cream", "kcal": 214, "icon": "\ud83e\udd5b", "macros": [2.4, 4.6, 19], "id": "dairy-sour-cream", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Cream Cheese", "kcal": 342, "icon": "\ud83e\uddc0", "macros": [6.2, 4.1, 34], "id": "dairy-cream-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Greek Yogurt", "kcal": 59, "icon": "\ud83e\udd5b", "macros": [10, 3.6, 0.4], "id": "dairy-greek-yogurt", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Buttermilk", "kcal": 40, "icon": "\ud83e\udd5b", "macros": [3.3, 4.8, 0.9], "id": "dairy-buttermilk", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Custard", "kcal": 122, "icon": "\ud83c\udf6e", "macros": [3.3, 18, 4], "id": "dairy-custard", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Pudding", "kcal": 120, "icon": "\ud83c\udf6e", "macros": [2.8, 20, 3], "id": "dairy-pudding", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Milkshake", "kcal": 113, "icon": "\ud83e\udd64", "macros": [3.5, 18, 2.5], "id": "dairy-milkshake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Yogurt Drink", "kcal": 54, "icon": "\ud83e\uddc3", "macros": [2.5, 8, 1.5], "id": "dairy-yogurt-drink", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Cottage Cheese", "kcal": 98, "icon": "\ud83e\uddc0", "macros": [11, 3.4, 4.3], "id": "dairy-cottage-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Ricotta", "kcal": 174, "icon": "\ud83e\uddc0", "macros": [11, 3, 13], "id": "dairy-ricotta", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Evaporated Milk", "kcal": 134, "icon": "\ud83e\udd5b", "macros": [6.8, 10, 7.6], "id": "dairy-evaporated-milk", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Gouda", "kcal": 356, "icon": "\ud83e\uddc0", "macros": [25, 2.2, 27], "id": "dairy-gouda", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Brie", "kcal": 334, "icon": "\ud83e\uddc0", "macros": [21, 0.5, 28], "id": "dairy-brie", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Parmesan", "kcal": 431, "icon": "\ud83e\uddc0", "macros": [38, 4.1, 29], "id": "dairy-parmesan", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Swiss Cheese", "kcal": 393, "icon": "\ud83e\uddc0", "macros": [27, 5.4, 28], "id": "dairy-swiss-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Feta", "kcal": 264, "icon": "\ud83e\uddc0", "macros": [14, 4.1, 21], "id": "dairy-feta", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Blue Cheese", "kcal": 353, "icon": "\ud83e\uddc0", "macros": [21, 2.3, 29], "id": "dairy-blue-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Goat Cheese", "kcal": 364, "icon": "\ud83e\uddc0", "macros": [22, 2.5, 30], "id": "dairy-goat-cheese", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "dairy", "name": "Kefir", "kcal": 60, "icon": "\ud83e\udd5b", "macros": [3.3, 4.7, 2], "id": "dairy-kefir", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Chocolate Cake", "kcal": 371, "icon": "\ud83c\udf70", "macros": [5.3, 57.6, 15.5], "id": "bakery-chocolate-cake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Vanilla Cake", "kcal": 340, "icon": "\ud83e\uddc1", "macros": [4.5, 57, 12], "id": "bakery-vanilla-cake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Cupcake", "kcal": 305, "icon": "\ud83e\uddc1", "macros": [4, 54, 11], "id": "bakery-cupcake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Brownie", "kcal": 466, "icon": "\ud83d\udfeb", "macros": [6.2, 59, 29], "id": "bakery-brownie", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Apple Pie", "kcal": 237, "icon": "\ud83e\udd67", "macros": [1.9, 34, 11], "id": "bakery-apple-pie", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Cheesecake", "kcal": 321, "icon": "\ud83c\udf70", "macros": [5.5, 26, 23], "id": "bakery-cheesecake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Chocolate Chip Cookie", "kcal": 488, "icon": "\ud83c\udf6a", "macros": [5.1, 65, 29], "id": "bakery-chocolate-chip-cookie", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Croissant (Bakery)", "kcal": 406, "icon": "\ud83e\udd50", "macros": [8.2, 46, 21], "id": "bakery-croissant", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Danish Pastry", "kcal": 353, "icon": "\ud83e\udd50", "macros": [6.5, 47, 20], "id": "bakery-danish-pastry", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Eclair", "kcal": 262, "icon": "\ud83c\udf69", "macros": [5.5, 30, 15], "id": "bakery-eclair", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Donut (Bakery)", "kcal": 452, "icon": "\ud83c\udf69", "macros": [4.9, 51, 25], "id": "bakery-donut", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Muffin (Bakery)", "kcal": 375, "icon": "\ud83e\uddc1", "macros": [6.2, 52, 16], "id": "bakery-muffin", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Scone", "kcal": 381, "icon": "\ud83e\udd6f", "macros": [7, 50, 16], "id": "bakery-scone", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Bagel (Bakery)", "kcal": 250, "icon": "\ud83e\udd6f", "macros": [10, 49, 1.5], "id": "bakery-bagel", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Pretzel", "kcal": 384, "icon": "\ud83e\udd68", "macros": [10, 80, 2.6], "id": "bakery-pretzel", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Garlic Bread", "kcal": 350, "icon": "\ud83c\udf5e", "macros": [8, 45, 18], "id": "bakery-garlic-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Pizza Slice", "kcal": 285, "icon": "\ud83c\udf55", "macros": [11, 33, 10], "id": "bakery-pizza-slice", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Burger Bun", "kcal": 240, "icon": "\ud83c\udf54", "macros": [9, 47, 4], "id": "bakery-burger-bun", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Hot Dog Bun", "kcal": 250, "icon": "\ud83c\udf2d", "macros": [9, 48, 4], "id": "bakery-hot-dog-bun", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Sandwich Bread", "kcal": 265, "icon": "\ud83e\udd6a", "macros": [9, 49, 3.2], "id": "bakery-sandwich-bread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Waffle", "kcal": 291, "icon": "\ud83e\uddc7", "macros": [7.9, 33, 14], "id": "bakery-waffle", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Cinnamon Roll", "kcal": 423, "icon": "\ud83e\udd6e", "macros": [6.8, 55, 20], "id": "bakery-cinnamon-roll", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Macaron", "kcal": 469, "icon": "\ud83c\udf61", "macros": [8.4, 60, 21], "id": "bakery-macaron", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Puff Pastry", "kcal": 558, "icon": "\ud83e\udd50", "macros": [7.3, 45, 38], "id": "bakery-puff-pastry", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Shortbread", "kcal": 502, "icon": "\ud83c\udf6a", "macros": [6, 64, 29], "id": "bakery-shortbread", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "bakery", "name": "Fruit Cake", "kcal": 324, "icon": "\ud83e\udd6e", "macros": [4.5, 63, 12], "id": "bakery-fruit-cake", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "beverages", "name": "Orange Juice", "kcal": 45, "icon": "\ud83e\uddc3", "macros": [0.7, 10, 0.2], "id": "beverages-orange-juice", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Apple Juice", "kcal": 46, "icon": "\ud83e\uddc3", "macros": [0.1, 11, 0.1], "id": "beverages-apple-juice", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Coca Cola", "kcal": 42, "icon": "\ud83e\udd64", "macros": [0, 10.6, 0], "id": "beverages-coca-cola", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Pepsi", "kcal": 41, "icon": "\ud83e\udd64", "macros": [0, 10.4, 0], "id": "beverages-pepsi", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Coffee", "kcal": 2, "icon": "\u2615", "macros": [0.3, 0, 0], "id": "beverages-coffee", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Tea", "kcal": 1, "icon": "\ud83c\udf75", "macros": [0, 0.3, 0], "id": "beverages-tea", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Milk Tea", "kcal": 30, "icon": "\ud83e\uddcb", "macros": [1.5, 5, 1], "id": "beverages-milk-tea", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Lemonade", "kcal": 40, "icon": "\ud83c\udf4b", "macros": [0, 10, 0], "id": "beverages-lemonade", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Beer", "kcal": 43, "icon": "\ud83c\udf7a", "macros": [0.5, 3.6, 0], "id": "beverages-beer", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Wine", "kcal": 83, "icon": "\ud83c\udf77", "macros": [0.1, 2.6, 0], "id": "beverages-wine", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Whiskey", "kcal": 250, "icon": "\ud83e\udd43", "macros": [0, 0, 0], "id": "beverages-whiskey", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Vodka", "kcal": 231, "icon": "\ud83c\udf78", "macros": [0, 0, 0], "id": "beverages-vodka", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Smoothie", "kcal": 37, "icon": "\ud83e\udd64", "macros": [1.5, 7, 0.5], "id": "beverages-smoothie", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Energy Drink", "kcal": 45, "icon": "\u26a1", "macros": [0, 11, 0], "id": "beverages-energy-drink", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Coconut Water", "kcal": 19, "icon": "\ud83e\udd65", "macros": [0.7, 3.7, 0.2], "id": "beverages-coconut-water", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Soda Water", "kcal": 0, "icon": "\ud83d\udca7", "macros": [0, 0, 0], "id": "beverages-soda-water", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Tomato Juice", "kcal": 17, "icon": "\ud83c\udf45", "macros": [0.9, 3.5, 0.1], "id": "beverages-tomato-juice", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Carrot Juice", "kcal": 40, "icon": "\ud83e\udd55", "macros": [0.9, 9.3, 0.2], "id": "beverages-carrot-juice", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Soy Milk", "kcal": 54, "icon": "\ud83e\udd5b", "macros": [3.3, 6, 1.8], "id": "beverages-soy-milk", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Almond Milk", "kcal": 17, "icon": "\ud83e\udd5b", "macros": [0.6, 1.5, 1.1], "id": "beverages-almond-milk", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Green Tea", "kcal": 1, "icon": "\ud83c\udf75", "macros": [0, 0, 0], "id": "beverages-green-tea", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Iced Tea", "kcal": 29, "icon": "\ud83e\uddcb", "macros": [0, 7.2, 0], "id": "beverages-iced-tea", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Latte", "kcal": 42, "icon": "\u2615", "macros": [2.2, 3.9, 1.8], "id": "beverages-latte", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Cappuccino", "kcal": 34, "icon": "\u2615", "macros": [2, 3.5, 1.6], "id": "beverages-cappuccino", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Espresso", "kcal": 9, "icon": "\u2615", "macros": [0.1, 1.7, 0.2], "id": "beverages-espresso", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Hot Chocolate", "kcal": 77, "icon": "\u2615", "macros": [2.5, 13, 2.5], "id": "beverages-hot-chocolate", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Pineapple Juice", "kcal": 53, "icon": "\ud83e\uddc3", "macros": [0.4, 13, 0.1], "id": "beverages-pineapple-juice", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "beverages", "name": "Grape Juice", "kcal": 60, "icon": "\ud83e\uddc3", "macros": [0.4, 15, 0.1], "id": "beverages-grape-juice", "basis": "per 100ml, as sold", "unit": "ml"}, {"category": "snacks", "name": "Potato Chips", "kcal": 536, "icon": "\ud83e\udd54", "macros": [7, 53, 35], "id": "snacks-potato-chips", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Popcorn", "kcal": 387, "icon": "\ud83c\udf7f", "macros": [13, 78, 4.3], "id": "snacks-popcorn", "basis": "per 100g dry \u2014 weigh before cooking", "unit": "g"}, {"category": "snacks", "name": "Pretzels", "kcal": 384, "icon": "\ud83e\udd68", "macros": [10, 80, 2.6], "id": "snacks-pretzels", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Crackers", "kcal": 502, "icon": "\ud83c\udf58", "macros": [9, 61, 26], "id": "snacks-crackers", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Peanuts (Snacks)", "kcal": 567, "icon": "\ud83e\udd5c", "macros": [26, 16, 49], "id": "snacks-peanuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Trail Mix", "kcal": 462, "icon": "\ud83e\udd5c", "macros": [14, 45, 30], "id": "snacks-trail-mix", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Granola Bar", "kcal": 471, "icon": "\ud83c\udf6b", "macros": [9.7, 64, 20], "id": "snacks-granola-bar", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Chocolate Bar", "kcal": 546, "icon": "\ud83c\udf6b", "macros": [7.5, 59, 30], "id": "snacks-chocolate-bar", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Candy", "kcal": 394, "icon": "\ud83c\udf6c", "macros": [0, 98, 0], "id": "snacks-candy", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Gum", "kcal": 360, "icon": "\ud83c\udf6c", "macros": [0, 97, 0], "id": "snacks-gum", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Marshmallow", "kcal": 318, "icon": "\ud83c\udf65", "macros": [1.8, 81, 0.2], "id": "snacks-marshmallow", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Beef Jerky", "kcal": 410, "icon": "\ud83e\udd69", "macros": [33, 11, 26], "id": "snacks-beef-jerky", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Sausage", "kcal": 301, "icon": "\ud83c\udf2d", "macros": [12, 2, 27], "id": "snacks-sausage", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Samosas", "kcal": 307, "icon": "\ud83e\udd5f", "macros": [5, 32, 18], "id": "snacks-samosas", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Spring Roll", "kcal": 220, "icon": "\ud83c\udf2f", "macros": [5, 36, 9], "id": "snacks-spring-roll", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Nachos", "kcal": 366, "icon": "\ud83c\udf2e", "macros": [7, 55, 20], "id": "snacks-nachos", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Cheese Puffs", "kcal": 567, "icon": "\ud83e\uddc0", "macros": [6, 55, 35], "id": "snacks-cheese-puffs", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Tortilla Chips", "kcal": 465, "icon": "\ud83c\udf2e", "macros": [7, 63, 23], "id": "snacks-tortilla-chips", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Pork Rinds", "kcal": 544, "icon": "\ud83e\udd53", "macros": [61, 0, 31], "id": "snacks-pork-rinds", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Seeds Mix", "kcal": 584, "icon": "\ud83c\udf3b", "macros": [21, 20, 51], "id": "snacks-seeds-mix", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Pita Chips", "kcal": 461, "icon": "\ud83c\udf58", "macros": [11, 63, 9], "id": "snacks-pita-chips", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Rice Cakes", "kcal": 387, "icon": "\ud83c\udf58", "macros": [8.2, 82, 2.8], "id": "snacks-rice-cakes", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Mixed Nuts", "kcal": 607, "icon": "\ud83e\udd5c", "macros": [20, 21, 54], "id": "snacks-mixed-nuts", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Dried Figs", "kcal": 249, "icon": "\ud83c\udf48", "macros": [3.3, 64, 0.9], "id": "snacks-dried-figs", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Raisins", "kcal": 299, "icon": "\ud83c\udf47", "macros": [3.1, 79, 0.5], "id": "snacks-raisins", "basis": "per 100g, as sold/prepared", "unit": "g"}, {"category": "snacks", "name": "Jelly Beans", "kcal": 375, "icon": "\ud83c\udf6c", "macros": [0, 93, 0], "id": "snacks-jelly-beans", "basis": "per 100g, as sold/prepared", "unit": "g"}];
var byId={};FOODS.forEach(f=>byId[f.id]=f);
function $(id){return document.getElementById(id);}
function slug(){var m=location.pathname.match(/\/([\w-]+)\.html/);return m?m[1]:"";}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
var plate=new Map(); /* id -> grams */
var lastTab="fruits",searching=false;
function clampQty(v){v=parseFloat(v);if(!isFinite(v))return 100;return Math.min(2000,Math.max(1,Math.round(v*10)/10));}
function totals(){
 var t={kcal:0,p:0,c:0,f:0,weight:0,n:plate.size};
 plate.forEach(function(g,id){var food=byId[id];if(!food)return;var k=g/100;
  t.kcal+=food.kcal*k;t.p+=food.macros[0]*k;t.c+=food.macros[1]*k;t.f+=food.macros[2]*k;t.weight+=g;});
 return t;
}
function target(){
 var p=window.GTProfile?GTProfile.load():null;
 /* v11: plate bars follow the active goal preset, so chart and bars can
    never disagree; Save target then persists that same split. */
 var ap=document.querySelector('.nv-preset[aria-pressed="true"]');
 var presetPct=ap?{p:+ap.dataset.p,c:+ap.dataset.c,f:+ap.dataset.f}:null;
 if(p&&p.targetCalories){
  var pct=presetPct||p.macroPct||null;
  var macros=pct?{proteinG:Math.round(p.targetCalories*pct.p/100/4),
   carbsG:Math.round(p.targetCalories*pct.c/100/4),
   fatG:Math.round(p.targetCalories*pct.f/100/9)}:(p.targetMacros||null);
  return {kcal:p.targetCalories,macros:macros,pct:pct,source:"profile"};
 }
 var slider=$("nv-kcal-range");
 return {kcal:slider?+slider.value:2000,macros:null,pct:presetPct,source:"widget"};
}
function note(html,cls){
 var n=$("gtNutNote");
 if(!n){n=document.createElement("div");n.id="gtNutNote";var w=document.querySelector(".nv-widget");if(w)w.parentNode.insertBefore(n,w);}
 n.className="gt-nut-note "+(cls||"");n.innerHTML=html;n.style.display=html?"block":"none";
}
function persist(){
 if(STAGE<9)return;
 try{localStorage.setItem("gt_nutrition_plate_v1",JSON.stringify({version:1,date:new Date().toISOString().slice(0,10),
  items:[...plate.entries()].map(([id,grams])=>({id:id,grams:grams})),
  defaultQuantity:clampQty($("defaultQuantity")?$("defaultQuantity").value:100)}));}
 catch(e){note("<strong>Could not save plate</strong> — browser storage unavailable or full. Plate above still works.","");}
}
function restore(){
 if(STAGE<9)return;
 var raw=null;try{raw=localStorage.getItem("gt_nutrition_plate_v1");}catch(e){}
 if(!raw)return;
 var p=null;try{p=JSON.parse(raw);}catch(e){note("<strong>Saved plate was corrupt</strong> and was ignored. Nothing else was deleted.","");return;}
 if(!p||p.version!==1||!Array.isArray(p.items))return;
 plate.clear();
 p.items.forEach(function(it){if(byId[it.id])plate.set(it.id,clampQty(it.grams));});
 if(p.defaultQuantity&&$("defaultQuantity"))$("defaultQuantity").value=clampQty(p.defaultQuantity);
 var today=new Date().toISOString().slice(0,10);
 if(p.date&&p.date!==today&&plate.size){
  note("<strong>This plate is from "+esc(p.date)+".</strong> It is a day plate — keep it if you are still tracking that day, or clear it to start today. <button type=\"button\" id=\"gtNutKeepPlate\">Keep plate</button> <button type=\"button\" id=\"gtNutClearStale\">Clear for today</button>","gt-nut-ok");
  setTimeout(function(){
   var k=$("gtNutKeepPlate"),c=$("gtNutClearStale");
   if(k)k.addEventListener("click",function(){persist();note("<strong>Plate kept</strong> and dated today.","gt-nut-ok");});
   if(c)c.addEventListener("click",function(){plate.clear();renderPlate();syncCards();persist();note("<strong>Plate cleared for today.</strong>","gt-nut-ok");});
  },0);
 }
}
function syncCards(){
 document.querySelectorAll(".food-card[data-gt-food-id]").forEach(function(card){
  var id=card.dataset.gtFoodId,on=plate.has(id);
  card.classList.toggle("selected",on);card.classList.toggle("gt-nut-selected",on);
  card.setAttribute("aria-pressed",on?"true":"false");
  var badge=card.querySelector(".gt-nut-badge");
  if(badge)badge.textContent=on?("✓ SELECTED — "+plate.get(id)+(byId[id].unit||"g")):"";
 });
 var counter=$("selectionCounter");if(counter)counter.style.display="none";
 var bar=$("gtNutStickyBar");
 if(bar){
  var t=totals();
  bar.style.display=(STAGE>=7&&plate.size)?"block":"none";
  document.body.classList.toggle("gt-nut-bar-on",!!(STAGE>=7&&plate.size));
  bar.textContent=plate.size+(plate.size===1?" food":" foods")+" • "+Math.round(t.kcal)+" kcal — View Plate ↓";
 }
 if($("selectedCountDisplay"))$("selectedCountDisplay").textContent=plate.size;
 if($("counterNumber"))$("counterNumber").textContent=plate.size;
}
function renderBars(){
 var host=$("gtNutBars");if(!host||STAGE<8)return;
 var t=totals(),tg=target();
 var tm=tg.macros;
 if(!tm&&tg.pct)tm={proteinG:Math.round(tg.kcal*tg.pct.p/100/4),carbsG:Math.round(tg.kcal*tg.pct.c/100/4),fatG:Math.round(tg.kcal*tg.pct.f/100/9)};
 if(!tm)tm={proteinG:Math.round(tg.kcal*0.30/4),carbsG:Math.round(tg.kcal*0.45/4),fatG:Math.round(tg.kcal*0.25/9)};
 function row(label,cur,goal,unit){
  var pct=goal>0?cur/goal*100:0;
  var rem=goal-cur;
  return '<div class="gt-nut-bar-row"><b>'+label+":</b> "+(Math.round(cur*10)/10)+" / "+goal+" "+unit+
   " ("+Math.round(pct)+"%) — "+(rem>=0?Math.round(rem*10)/10+" "+unit+" remaining":Math.abs(Math.round(rem*10)/10)+" "+unit+" over")+
   '<div class="gt-nut-track"><div class="gt-nut-fill'+(pct>100?" over":"")+'" style="width:'+Math.min(100,pct)+'%"></div></div></div>';
 }
 host.innerHTML="<h3>Your plate macros &amp; daily target</h3>"+
  row("Calories",t.kcal,tg.kcal,"kcal")+row("Protein",t.p,tm.proteinG,"g")+
  row("Carbs",t.c,tm.carbsG,"g")+row("Fat",t.f,tm.fatG,"g")+
  '<label>Daily calorie target <input type="number" id="gtNutTargetInput" min="800" max="6000" step="1" value="'+tg.kcal+'"></label> '+
  '<button type="button" id="gtNutTargetSave">Save target</button>'+
  "<p>Target source: "+(tg.source==="profile"?"your saved Calorie Calculator profile":"the goal slider above")+
  ". Saving here updates only the target in your profile — your saved stats are kept.</p>"+
  "<small>Protein, carbs and fat use typical values per 100 g for each food and scale "+
  "with the quantity you set. They are estimates for planning, not medical advice — "+
  "check labels for exact values. Alcohol calories come mostly from alcohol itself, "+
  "so beer, wine and spirits show little or no macro grams.</small>";
 var save=$("gtNutTargetSave");
 if(save)save.addEventListener("click",function(){
  var v=Math.round(parseFloat($("gtNutTargetInput").value));
  if(!(v>=800&&v<=6000)){note("<strong>Target must be 800–6,000 kcal.</strong>","");return;}
  var pct=tg.pct||{p:30,c:45,f:25};
  if(window.GTProfile)GTProfile.save({targetCalories:v,macroPct:pct,
   targetMacros:{proteinG:Math.round(v*pct.p/100/4),carbsG:Math.round(v*pct.c/100/4),fatG:Math.round(v*pct.f/100/9)},source:"nutrition"});
  var slider=$("nv-kcal-range");if(slider){slider.min=800;slider.max=6000;slider.step=1;slider.value=v;slider.dispatchEvent(new Event("input",{bubbles:true}));}
  renderBars();note("<strong>Daily target saved:</strong> "+v+" kcal.","gt-nut-ok");
 });
}
function updateTotalsOnly(){
 var t=totals();
 if($("totalCalories"))$("totalCalories").textContent=Math.round(t.kcal*10)/10;
 if($("foodCount"))$("foodCount").textContent=t.n+" Foods";
 if($("avgCalories"))$("avgCalories").textContent=(t.n?Math.round(t.kcal/t.n*10)/10:0)+" Avg";
 if($("totalWeight"))$("totalWeight").textContent=Math.round(t.weight)+"g";
 /* per-item kcal text without rebuilding inputs */
 document.querySelectorAll(".added-food-item[data-gt-food-id]").forEach(function(el){
  var id=el.dataset.gtFoodId,food=byId[id],g=plate.get(id);
  var strong=el.querySelector(".gt-nut-item-kcal");
  if(strong&&food){strong.textContent=(Math.round(food.kcal*g/100*10)/10)+" cal";
   var line=strong.parentElement;
   if(line)line.innerHTML='<strong class="gt-nut-item-kcal">'+strong.textContent+"</strong> • P "+
    (Math.round(food.macros[0]*g/100*10)/10)+"g C "+(Math.round(food.macros[1]*g/100*10)/10)+
    "g F "+(Math.round(food.macros[2]*g/100*10)/10)+"g";}
 });
 syncCards();renderBars();
}
function renderPlate(){
 var host=$("selectedFoods");if(!host)return;
 if(!plate.size){
  host.innerHTML='<div class="empty-state"><p>No foods selected yet</p><small>Click on food items to add them here</small></div>';
  updateTotalsOnly();return;
 }
 host.innerHTML=[...plate.entries()].map(function(entry){
  var id=entry[0],g=entry[1],food=byId[id];
  return '<div class="added-food-item" data-gt-food-id="'+esc(id)+'"><div class="item-details">'+
   '<div class="item-name">'+esc(food.name)+'</div>'+
   '<div class="item-calories">'+food.kcal+" cal per 100"+food.unit+" — "+esc(food.basis)+"</div>"+
   '<div class="quantity-control"><button type="button" class="quantity-btn" data-gt-step="-25" aria-label="Decrease quantity by 25">−25</button>'+
   '<input aria-label="Quantity for '+esc(food.name)+'" type="number" class="form-control gt-nut-qty" value="'+g+'" min="1" max="2000"> <span>'+food.unit+"</span>"+
   '<button type="button" class="quantity-btn" data-gt-step="25" aria-label="Increase quantity by 25">+25</button></div>'+
   (STAGE>=6?'<div class="gt-nut-chips">'+[50,100,150,200].map(v=>'<button type="button" data-gt-chip="'+v+'">'+v+food.unit+"</button>").join("")+"</div>":"")+
   '<div class="item-calories"><strong class="gt-nut-item-kcal">'+(Math.round(food.kcal*g/100*10)/10)+" cal</strong> • P "+
   (Math.round(food.macros[0]*g/100*10)/10)+"g C "+(Math.round(food.macros[1]*g/100*10)/10)+"g F "+(Math.round(food.macros[2]*g/100*10)/10)+"g</div></div>"+
   '<div><button type="button" class="btn btn-sm btn-danger mt-2" data-gt-remove aria-label="Remove '+esc(food.name)+'">×</button></div></div>';
 }).join("");
 host.querySelectorAll(".added-food-item").forEach(function(el){
  var id=el.dataset.gtFoodId;
  var input=el.querySelector(".gt-nut-qty");
  input.addEventListener("input",function(){
   if(input.value==="")return; /* intermediate empty allowed, focus kept */
   plate.set(id,clampQty(input.value));updateTotalsOnly();persist();
  });
  input.addEventListener("change",function(){input.value=clampQty(input.value);plate.set(id,+input.value);updateTotalsOnly();persist();});
  el.querySelectorAll("[data-gt-step]").forEach(b=>b.addEventListener("click",function(){
   plate.set(id,clampQty(plate.get(id)+(+b.dataset.gtStep)));input.value=plate.get(id);updateTotalsOnly();persist();
  }));
  el.querySelectorAll("[data-gt-chip]").forEach(b=>b.addEventListener("click",function(){
   plate.set(id,clampQty(+b.dataset.gtChip));input.value=plate.get(id);updateTotalsOnly();persist();
  }));
  el.querySelector("[data-gt-remove]").addEventListener("click",function(){
   plate.delete(id);renderPlate();syncCards();persist();
  });
 });
 updateTotalsOnly();
}
function toggleFood(id,card){
 if(plate.has(id))plate.delete(id);
 else plate.set(id,clampQty($("defaultQuantity")?$("defaultQuantity").value:100));
 renderPlate();syncCards();persist();
 if(card&&document.activeElement!==card)card.focus({preventScroll:true});
}
function normalizeQuery(q){
 q=q.trim().toLowerCase();
 if(q.length>3&&q.endsWith("s"))q=q.slice(0,-1);
 return q;
}
function applySearch(){
 var input=$("searchInput");if(!input)return;
 var q=normalizeQuery(input.value);
 searching=q.length>0;
 var visible=0;
 document.querySelectorAll(".food-item").forEach(function(item){
  var name=(item.dataset.name||"").toLowerCase();
  var show=!item.dataset.gt10dup&&(!searching||name.includes(q)||normalizeQuery(name).includes(q)); /* v13: dups stay hidden in search */
  item.style.display=show?"":"none";if(show)visible++;
 });
 document.querySelectorAll(".tab-pane").forEach(function(pane){
  if(searching){
   var has=[...pane.querySelectorAll(".food-item")].some(i=>i.style.display!=="none");
   pane.style.display=has?"block":"none";
   pane.classList.toggle("active",has);pane.classList.toggle("show",has);
  }else{
   pane.style.display="";
   var on=pane.id===lastTab;
   pane.classList.toggle("active",on);pane.classList.toggle("show",on);
  }
 });
 document.querySelectorAll("[data-bs-target]").forEach(function(tab){
  var on=!searching&&tab.getAttribute("data-bs-target")==="#"+lastTab;
  tab.classList.toggle("active",on);tab.setAttribute("aria-selected",on?"true":"false");
 });
 var count=document.querySelector(".gt5-food-count");
 if(count)count.textContent=searching?(visible+" food"+(visible===1?"":"s")+' match "'+input.value.trim()+'" across all categories')
  :("Showing "+document.querySelectorAll("#"+lastTab+" .food-item:not([data-gt10dup])").length+" foods in "+lastTab+" — 234 unique foods across eight categories. Search to find any food.");
 var empty=document.querySelector(".gt5-no-foods");
 if(empty)empty.classList.toggle("gt5-on",searching&&visible===0);
}
function makePdf(lines){
 var pages=[],per=42;
 for(var i=0;i<lines.length;i+=per)pages.push(lines.slice(i,i+per));
 if(!pages.length)pages=[[]];
 var objs=[];function obj(b){objs.push(b);return objs.length;}
 function escPdf(t){return String(t).replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)").replace(/[^\x20-\x7E]/g,"-");}
 var fontId=obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
 var fontBId=obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
 var pageIds=[];
 var contentIds=pages.map(function(pageLines){
  var stream="BT /F2 20 Tf 56 780 Td (GymTranning Nutrition Report) Tj ET\n";var y=748;
  pageLines.forEach(function(line){var bold=line.charAt(0)==="#";var text=bold?line.slice(1):line;
   stream+="BT "+(bold?"/F2 13":"/F1 11.5")+" Tf 56 "+y+" Td ("+escPdf(text)+") Tj ET\n";y-=bold?22:17;});
  stream+="BT /F1 9 Tf 56 40 Td (Generated by GymTranning - estimates for planning, not medical advice.) Tj ET";
  return obj("<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream");
 });
 var pagesId=objs.length+pages.length+1;
 contentIds.forEach(function(cid){pageIds.push(obj("<< /Type /Page /Parent "+pagesId+" 0 R /MediaBox [0 0 595 842] /Contents "+cid+" 0 R /Resources << /Font << /F1 "+fontId+" 0 R /F2 "+fontBId+" 0 R >> >> >>"));});
 obj("<< /Type /Pages /Kids ["+pageIds.map(id=>id+" 0 R").join(" ")+"] /Count "+pageIds.length+" >>");
 var catalogId=obj("<< /Type /Catalog /Pages "+pagesId+" 0 R >>");
 var out="%PDF-1.4\n",offsets=[];
 objs.forEach(function(body,i){offsets[i]=out.length;out+=(i+1)+" 0 obj\n"+body+"\nendobj\n";});
 var xref=out.length;
 out+="xref\n0 "+(objs.length+1)+"\n0000000000 65535 f \n";
 offsets.forEach(function(off){out+=String(off).padStart(10,"0")+" 00000 n \n";});
 out+="trailer\n<< /Size "+(objs.length+1)+" /Root "+catalogId+" 0 R >>\nstartxref\n"+xref+"\n%%EOF";
 return new Blob([out],{type:"application/pdf"});
}
function exportPdf(){
 var t=totals(),tg=target();
 if(!plate.size){note("<strong>No items to export.</strong> Add foods to your plate first.","");return null;}
 var macroKcal=t.p*4+t.c*4+t.f*9;
 var lines=["#Date: "+new Date().toLocaleDateString(),"","#Summary",
  "Total items: "+t.n,"Total weight: "+Math.round(t.weight)+" g",
  "Total calories: "+(Math.round(t.kcal*10)/10)+" cal",
  "Daily target: "+tg.kcal+" cal ("+Math.round(t.kcal/tg.kcal*100)+"% of target, "+
   (tg.kcal-t.kcal>=0?Math.round(tg.kcal-t.kcal)+" cal remaining":Math.abs(Math.round(tg.kcal-t.kcal))+" cal over")+")",
  "Protein: "+(Math.round(t.p*10)/10)+" g ("+(macroKcal?Math.round(t.p*4/macroKcal*100):0)+"% of macro calories)",
  "Carbs: "+(Math.round(t.c*10)/10)+" g ("+(macroKcal?Math.round(t.c*4/macroKcal*100):0)+"%)",
  "Fat: "+(Math.round(t.f*10)/10)+" g ("+(macroKcal?Math.round(t.f*9/macroKcal*100):0)+"%)",
  "Note: alcohol calories come from alcohol itself, not macros.","","#Foods"];
 plate.forEach(function(g,id){var f=byId[id];
  lines.push(f.name+" - "+g+f.unit+" - "+(Math.round(f.kcal*g/100*10)/10)+" cal - P "+(Math.round(f.macros[0]*g/100*10)/10)+" g, C "+(Math.round(f.macros[1]*g/100*10)/10)+" g, F "+(Math.round(f.macros[2]*g/100*10)/10)+" g ("+f.basis+")");});
 lines.push("","Values are typical estimates, scaled to your quantities.","For planning only - not medical advice. Check food labels for exact values.");
 var blob=makePdf(lines);
 window.__gtNutLastPdf=blob;
 var a=document.createElement("a");a.href=URL.createObjectURL(blob);
 a.download="nutrition-report-"+new Date().toISOString().slice(0,10)+".pdf";
 document.body.appendChild(a);a.click();a.remove();
 return blob;
}
function inject(){
 var tabs=$("foodTabsContent");if(!tabs||tabs.dataset.gtNut)return;
 /* wait for cards rendered by page script */
 if(!document.querySelector(".food-card")){setTimeout(inject,400);return;}
 tabs.dataset.gtNut=String(STAGE);
 /* stable ids + basis on cards (match by category pane + name) */
 document.querySelectorAll(".tab-pane").forEach(function(pane){
  pane.querySelectorAll(".food-card").forEach(function(card){
   var nameEl=card.querySelector(".food-name");
   var name=(nameEl||{}).textContent.trim();
   var food=FOODS.find(f=>f.category===pane.id&&(f.name===name||f.name.indexOf(name+" (")===0));
   if(!food)return;
   if(nameEl)nameEl.textContent=food.name;
   card.dataset.gtFoodId=food.id;
   card.setAttribute("role","button");card.setAttribute("tabindex","0");
   card.setAttribute("aria-pressed","false");
   card.setAttribute("aria-label",food.name+", "+food.kcal+" calories "+food.basis+". Activate to add or remove.");
   if(STAGE>=4&&!card.querySelector(".gt-nut-basis")){
    var b=document.createElement("span");b.className="gt-nut-basis";b.textContent=food.basis;card.appendChild(b);
   }
   if(!card.querySelector(".gt-nut-badge")){
    var badge=document.createElement("span");badge.className="gt-nut-badge";card.appendChild(badge);
   }
  });
 });
 if(STAGE>=7&&!$("gtNutStickyBar")){
  var bar=document.createElement("button");bar.id="gtNutStickyBar";bar.type="button";
  bar.addEventListener("click",function(){var el=document.querySelector(".calculator-section");if(el)el.scrollIntoView({behavior:"smooth"});});
  document.body.appendChild(bar);
 }
 if(STAGE>=8&&!$("gtNutBars")){
  var bars=document.createElement("div");bars.id="gtNutBars";bars.className="gt-nut-bars";
  var sel=$("selectedFoods");if(sel&&sel.parentNode)sel.parentNode.insertBefore(bars,sel.nextSibling);
 }
 if(STAGE>=10){
  /* copy audit: ounces/micronutrient database claims softened */
  document.querySelectorAll("main#app p,main#app .faq-answer").forEach(function(el){
   if(/grams or ounces/.test(el.textContent))el.textContent=el.textContent.replace("grams or ounces","grams (beverages in millilitres)");
   if(/includes data on macronutrients \(proteins, carbohydrates, fats\), micronutrients/.test(el.textContent))
    el.textContent="A food nutrition database is an organized collection of nutritional profiles for various raw and processed foods. This database lists calories and macronutrients (protein, carbs, fat) per 100g or 100ml; it does not list micronutrients.";
  });
 }
 restore();renderPlate();syncCards();applySearch();
}
document.addEventListener("click",function(e){
 if(slug()!=="nutrition")return;
 var card=e.target.closest?e.target.closest(".food-card[data-gt-food-id]"):null;
 if(card){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();toggleFood(card.dataset.gtFoodId,card);return;}
 var tab=e.target.closest?e.target.closest("[data-bs-target]"):null;
 if(tab&&STAGE>=5){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  lastTab=tab.getAttribute("data-bs-target").slice(1);
  var input=$("searchInput");if(input)input.value="";
  applySearch();return;
 }
 var btn=e.target.closest?e.target.closest("button"):null;
 if(btn&&/clear all items/i.test(btn.textContent||"")){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  if(!plate.size){note("<strong>Plate is already empty.</strong>","gt-nut-ok");return;}
  if(confirm("Clear your whole plate?")){plate.clear();renderPlate();syncCards();persist();note("<strong>Plate cleared.</strong>","gt-nut-ok");}
  return;
 }
 if(btn&&/export as pdf/i.test(btn.textContent||"")&&STAGE>=10){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();exportPdf();return;
 }
},true);
document.addEventListener("keydown",function(e){
 if(slug()!=="nutrition")return;
 var card=e.target.closest?e.target.closest(".food-card[data-gt-food-id]"):null;
 if(card&&(e.key==="Enter"||e.key===" ")){e.preventDefault();toggleFood(card.dataset.gtFoodId,card);return;}
 var tab=e.target.closest?e.target.closest("[data-bs-target]"):null;
 if(tab&&(e.key==="ArrowRight"||e.key==="ArrowLeft")){
  var tabs=[...document.querySelectorAll("[data-bs-target]")];
  var i=tabs.indexOf(tab),next=tabs[(i+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length];
  e.preventDefault();next.focus();next.click();
 }
},true);
document.addEventListener("input",function(e){
 if(slug()!=="nutrition")return;
 if(e.target.id==="searchInput"&&STAGE>=5){e.stopPropagation();e.stopImmediatePropagation();applySearch();}
 if(e.target.id==="defaultQuantity"){
  var v=clampQty(e.target.value);
  if(+e.target.value!==v&&e.target.value!=="")e.target.value=v;
  persist();
 }
 if(e.target.id==="nv-kcal-range"&&STAGE>=8){setTimeout(renderBars,0);}
},true);
function tick(){if(slug()==="nutrition")inject();}
window.addEventListener("hashchange",function(){setTimeout(tick,80);setTimeout(tick,700);setTimeout(tick,1600);});
if(window.MutationObserver){var app=document.getElementById("app");if(app)new MutationObserver(tick).observe(app,{childList:true});}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",tick);else tick();
window.__gtNutEngine={foods:FOODS,plate:plate,totals:totals,clampQty:clampQty,exportPdf:exportPdf,
 setPlate:function(items){plate.clear();items.forEach(([id,g])=>plate.set(id,clampQty(g)));renderPlate();syncCards();persist();}};
})();

