-- Names and prices exactly as supplied. image_url stays NULL ("Photo Coming Soon").
insert into menu_categories (name, slug, sort_order) values
('Appetizer','appetizer',1),('Kids Meal','kids-meal',2),('Sushi & Nigiri','sushi-nigiri',3),
('Soups','soups',4),('Fish','fish',5),('Beef','beef',6),('Salads','salads',7),
('Vegetables','vegetables',8),('Drinks of the House','drinks-of-the-house',9),
('House Special Mojitos','house-special-mojitos',10),('Rice & Noodles','rice-noodles',11),
('Chicken','chicken',12),('Dessert','dessert',13),('Bento Box','bento-box',14),('Carbonated','carbonated',15);

insert into menu_items (category_id, name, slug, price)
select c.id, v.name, trim(both '-' from regexp_replace(lower(v.name), '[^a-z0-9]+', '-', 'g')), v.price
from (values
('appetizer','Chicken Nan Ban (5 pcs)',510),('appetizer','Fried Calamari',540),
('appetizer','Prawn Tempura (5 Pcs)',690),('appetizer','Deep Fried Prawn Cheung Fung (5 Pcs)',690),
('appetizer','Chicken Gyoza (5 Pcs)',470),('appetizer','Chicken Shumai (5 Pcs)',560),
('appetizer','Beef Gyoza (5 Pcs)',599),('appetizer','Steamed Wonton With Minced Chicken Gravy',650),
('appetizer','Fish Cake (5 Pcs)',690),('appetizer','Karaage Chicken',630),
('kids-meal','Katsu Chicken Rice Bowl',590),('kids-meal','Katsu Fish Rice Bowl',590),
('kids-meal','Fish and Chips (Japanese Style)',690),
('sushi-nigiri','California Maki Roll',699),('sushi-nigiri','Salmon Maki Roll',799),
('sushi-nigiri','Teriyaki Special Prawn Roll',750),('sushi-nigiri','Salmon Nigiri',799),
('sushi-nigiri','Tuna Maki Roll',699),
('soups','Mixed Seafood Soup with Coconut Milk (1:2)',690),('soups','Thai Clear Soup (1:2)',590),
('soups','Thai Thick Soup (1:2)',690),('soups','Ramen Mix Soup (1:2)',780),
('soups','Beef Ramen Soup (1:2)',850),('soups','Dumpling Noodles Soup (1:2)',650),
('fish','Midori Green Fish Curry (1:2)',680),('fish','Schezwan Chili Fish Curry (1:2)',650),
('fish','Fisherman''s Basket',690),('fish','Mixed Seafood with Thai Green Curry',650),
('fish','Pan Fried Fish with Pow Pow Salsa (1:2)',650),('fish','Whole Fried Snapper (1:2)',1199),
('beef','Beef with Wild Mushroom (1:2)',680),('beef','Beef Meatball Curry (1:2)',730),
('beef','Beef with Black Paper (1:2)',690),('beef','Stir Fried Beef with Wasabi Sauce',750),
('beef','Zesty Lime Beef Curry (1:2)',690),('beef','Beef Penang Curry',750),
('salads','Teriyaki Specials Seafoods Salad',690),('salads','Thai Crab Salad',690),
('vegetables','Teriyaki Vegetable',450),('vegetables','Grilled Garlic Mushroom',550),
('drinks-of-the-house','Fresh Orange Squeezed',350),('drinks-of-the-house','Shocking Mango',330),
('drinks-of-the-house','Blueberry Sensation',320),('drinks-of-the-house','Suicide Watermelon',320),
('drinks-of-the-house','Strawberry Romance',320),('drinks-of-the-house','Thai Iced BOBA Milk Tea',450),
('drinks-of-the-house','Thai Peach Milk Tea',450),('drinks-of-the-house','Ice Blended Strawberry',360),
('drinks-of-the-house','Cinderella',330),('drinks-of-the-house','Water H₂O',20),
('house-special-mojitos','Virgin Mojito',320),('house-special-mojitos','Mango Mojito',360),
('house-special-mojitos','Orange Mojito',360),('house-special-mojitos','Blueberry Mojito',360),
('rice-noodles','Sea Food Fried Rice (1:2)',540),('rice-noodles','Nagasaki Fried Rice (1:2)',499),
('rice-noodles','Egg Chicken Fried Rice (1:2)',470),('rice-noodles','Sea Food Mix Udon (1:2)',590),
('rice-noodles','Sticky Rice (1:1)',200),('rice-noodles','Teriyaki Chicken Udon (1:2)',590),
('rice-noodles','Teriyaki Special Chicken Lowmen',690),('rice-noodles','Teriyaki Special Seafood Lowmen',750),
('rice-noodles','Teriyaki Special Beef Lowmen',750),
('chicken','Teriyaki Chicken (1:2)',590),('chicken','Jalapeno Chicken (1:2)',590),
('chicken','Mochiko Chicken (1:2)',590),('chicken','General Tso''s Chicken (1:2)',590),
('chicken','Miso Chicken Curry (1:2)',650),('chicken','Chicken with Red Curry Sauce',650),
('chicken','Thai Green Curry with Chicken',650),('chicken','Chicken with Cashew Nut Curry',750),
('chicken','Thai Chicken Penang Curry',650),('chicken','Hong Kong Style Chicken',680),
('dessert','Coconut Ice Cream',250),('dessert','Coconut Ice Cream with Crisp',450),
('dessert','Coconut Ice Cream with Sticky Rice',490),
('bento-box','Bento Ekiben (1:1)',890),('bento-box','Bento Korako (1:1)',980),
('bento-box','Bento Aisai (1:1)',890),
('carbonated','Carbonated Drink',75)
) as v(cat, name, price)
join menu_categories c on c.slug = v.cat;

-- Sanity check: expect 15 categories, 80 items
-- select (select count(*) from menu_categories), (select count(*) from menu_items);
