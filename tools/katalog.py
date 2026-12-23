# Artikelkatalog der Einkaufsliste – die eine Quelle für App (docs/katalog.js) und Gemini-Bildbögen.
# Jeder Eintrag: "Deutscher Name": "englische Bildbeschreibung für Gemini".
# Aufruf: python tools/katalog.py   -> schreibt docs/katalog.js und gemini-bilder/BOEGEN-NEU.md für Artikel ohne Bild

KATALOG = {
 'Obst & Gemüse': {
  'Äpfel': 'three red apples', 'Bananen': 'a bunch of yellow bananas', 'Birnen': 'two green pears', 'Orangen': 'three oranges',
  'Mandarinen': 'a few mandarins with one leaf', 'Zitronen': 'two lemons', 'Limetten': 'three limes', 'Weintrauben': 'a bunch of green grapes',
  'Erdbeeren': 'a small pile of fresh strawberries', 'Heidelbeeren': 'a small bowl of blueberries', 'Kiwis': 'two kiwis, one cut in half', 'Ananas': 'a whole pineapple',
  'Avocado': 'an avocado and one half with the pit', 'Tomaten': 'three red vine tomatoes', 'Gurke': 'one cucumber', 'Paprika': 'three bell peppers, red, yellow and green',
  'Zucchini': 'two green zucchini', 'Aubergine': 'one eggplant', 'Karotten': 'a bundle of carrots', 'Kartoffeln': 'a small pile of potatoes',
  'Süßkartoffeln': 'two sweet potatoes', 'Zwiebeln': 'three brown onions', 'Rote Zwiebeln': 'two red onions', 'Knoblauch': 'a garlic bulb and two cloves',
  'Ingwer': 'a piece of ginger root', 'Lauch': 'one leek', 'Brokkoli': 'a head of broccoli', 'Blumenkohl': 'a cauliflower head',
  'Kohlrabi': 'a kohlrabi with leaves', 'Spinat': 'a pile of fresh spinach leaves', 'Feldsalat': "a small heap of lamb's lettuce", 'Eisbergsalat': 'an iceberg lettuce head',
  'Rucola': 'a small heap of arugula', 'Champignons': 'a few white button mushrooms', 'Frühlingszwiebeln': 'a bunch of spring onions', 'Radieschen': 'a bunch of radishes',
  'Mais': 'two corn cobs', 'Petersilie': 'a bunch of flat-leaf parsley', 'Schnittlauch': 'a bunch of chives', 'Basilikum': 'a basil plant in a small pot',
  'Nektarinen': 'two nectarines', 'Pfirsiche': 'two peaches', 'Pflaumen': 'a few purple plums', 'Aprikosen': 'a few apricots',
  'Kirschen': 'a small heap of red cherries with stems', 'Himbeeren': 'a small bowl of raspberries', 'Brombeeren': 'a small bowl of blackberries', 'Johannisbeeren': 'a few bunches of red currants',
  'Mango': 'one ripe mango', 'Papaya': 'a papaya and one half with seeds', 'Melone': 'a cantaloupe melon with one slice cut', 'Wassermelone': 'a slice of watermelon',
  'Granatapfel': 'a pomegranate and one half showing seeds', 'Grapefruit': 'a pink grapefruit and one half', 'Feigen': 'a few fresh figs, one cut open', 'Datteln': 'a small bowl of dates',
  'Kokosnuss': 'a brown coconut and one half', 'Physalis': 'a few physalis berries with papery husks', 'Maracuja': 'two passion fruits, one cut open', 'Rhabarber': 'a few red rhubarb stalks',
  'Rosenkohl': 'a small heap of brussels sprouts', 'Rotkohl': 'a red cabbage with one half cut', 'Weißkohl': 'a white cabbage head', 'Wirsing': 'a savoy cabbage head',
  'Grünkohl': 'a bunch of curly kale', 'Sellerie': 'a celery root', 'Staudensellerie': 'a bunch of celery stalks with leaves', 'Fenchel': 'a fennel bulb',
  'Spargel': 'a bundle of white asparagus', 'Grüner Spargel': 'a bundle of green asparagus', 'Rote Bete': 'two beetroots, one cut open', 'Pastinaken': 'a few parsnips',
  'Kürbis': 'an orange hokkaido pumpkin', 'Butternutkürbis': 'a butternut squash', 'Grüne Bohnen': 'a small heap of green beans', 'Zuckerschoten': 'a small heap of snow peas',
  'Mangold': 'a bunch of rainbow swiss chard', 'Chinakohl': 'a napa cabbage', 'Römersalat': 'a romaine lettuce', 'Kopfsalat': 'a butterhead lettuce',
  'Chicorée': 'two chicory heads', 'Kirschtomaten': 'a small bowl of cherry tomatoes', 'Chili': 'a few red chili peppers', 'Schalotten': 'a few shallots',
  'Pilze': 'a mix of brown and white mushrooms', 'Austernpilze': 'a cluster of oyster mushrooms', 'Dill': 'a bunch of fresh dill', 'Minze': 'a bunch of fresh mint',
  'Rosmarin': 'a few rosemary sprigs', 'Thymian': 'a few thyme sprigs', 'Koriander': 'a bunch of fresh coriander', 'Kresse': 'a small box of garden cress',
  'Oliven': 'a small bowl of green and black olives', 'Salatmischung': 'a bowl of mixed salad leaves',
 },
 'Brot & Gebäck': {
  'Brot': 'a round crusty loaf of bread', 'Toastbrot': 'sliced white toast bread in a plain clear bag', 'Vollkornbrot': 'a dark whole grain bread loaf with seeds, partly sliced', 'Brötchen': 'three crusty bread rolls',
  'Laugenbrezeln': 'two soft pretzels', 'Baguette': 'one baguette', 'Knäckebrot': 'a stack of crispbread', 'Croissants': 'two croissants',
  'Wraps': 'a stack of tortilla wraps', 'Zwieback': 'a stack of rusks',
  'Roggenbrot': 'a dark rye bread loaf', 'Dinkelbrot': 'a spelt bread loaf', 'Pumpernickel': 'a few slices of pumpernickel', 'Ciabatta': 'a ciabatta loaf',
  'Fladenbrot': 'a round turkish flatbread with sesame', 'Pita': 'a stack of pita breads', 'Bagels': 'two sesame bagels', 'Burgerbrötchen': 'two burger buns with sesame',
  'Hot-Dog-Brötchen': 'two long hot dog buns', 'Aufbackbrötchen': 'a few par-baked bread rolls on a baking tray', 'Laugenstangen': 'two pretzel sticks with coarse salt', 'Berliner': 'two jam doughnuts dusted with powdered sugar',
  'Donuts': 'two glazed donuts with sprinkles', 'Muffins': 'two chocolate chip muffins', 'Waffeln': 'two golden waffles', 'Tortenboden': 'a round sponge flan base',
 },
 'Milch & Käse': {
  'Milch': 'a plain white milk carton without text', 'Käse': 'a wedge of cheese', 'Hafermilch': 'a plain beige oat milk carton without text', 'Butter': 'a block of butter in plain gold foil, partly opened',
  'Margarine': 'a plain tub of margarine without text', 'Sahne': 'a small plain cream carton without text', 'Schmand': 'a small plain tub of sour cream without text', 'Saure Sahne': 'a small glass of sour cream',
  'Crème fraîche': 'a small bowl of crème fraîche', 'Joghurt': 'a plain fruit yogurt cup without text', 'Naturjoghurt': 'a glass jar of plain yogurt', 'Quark': 'a plain tub of quark without text',
  'Frischkäse': 'a small plain tub of cream cheese without text', 'Mozzarella': 'a mozzarella ball on a small plate', 'Feta': 'a block of feta cheese', 'Gouda': 'a wedge of gouda with yellow rind',
  'Emmentaler': 'a wedge of swiss cheese with holes', 'Parmesan': 'a wedge of parmesan', 'Reibekäse': 'a small bowl of grated cheese', 'Käseaufschnitt': 'a fanned stack of cheese slices',
  'Eier': 'an egg carton with six brown eggs', 'Pudding': 'a vanilla pudding in a glass', 'Milchreis': 'a bowl of rice pudding with cinnamon',
  'Laktosefreie Milch': 'a plain white milk carton with a blue cap, without text', 'Buttermilch': 'a glass bottle of buttermilk without label', 'Kefir': 'a glass of kefir', 'Sojamilch': 'a plain light green soy milk carton without text',
  'Mandelmilch': 'a plain almond milk carton without text and a few almonds', 'Kondensmilch': 'a small plain can of evaporated milk without label', 'Sprühsahne': 'a can of whipped cream spray without text and a swirl of cream', 'Griechischer Joghurt': 'a bowl of thick greek yogurt',
  'Skyr': 'a plain skyr cup without text', 'Trinkjoghurt': 'a small plain bottle of drinking yogurt without text', 'Kräuterbutter': 'a round of herb butter', 'Mascarpone': 'a small plain tub of mascarpone without text',
  'Ricotta': 'a small bowl of ricotta', 'Hüttenkäse': 'a small bowl of cottage cheese', 'Camembert': 'a round camembert with one wedge cut', 'Brie': 'a wedge of brie',
  'Halloumi': 'a block of halloumi cheese', 'Ziegenkäse': 'a log of goat cheese with one slice', 'Blauschimmelkäse': 'a wedge of blue cheese', 'Schmelzkäse': 'a few individually wrapped processed cheese slices',
  'Pizzakäse': 'a small bowl of shredded mozzarella', 'Raclettekäse': 'a few slices of raclette cheese', 'Wachteleier': 'a small carton of speckled quail eggs', 'Vanillesoße': 'a small jug of vanilla sauce',
  'Grießpudding': 'a bowl of semolina pudding with red berry sauce',
 },
 'Fleisch & Fisch': {
  'Fleisch': 'a raw beef steak on butcher paper', 'Wurst': 'a ring of sausage', 'Aufschnitt': 'a fanned arrangement of cold cuts', 'Hackfleisch': 'raw minced meat on butcher paper',
  'Hähnchenbrust': 'two raw chicken breasts on butcher paper', 'Hähnchenschenkel': 'two raw chicken legs on butcher paper', 'Putenbrust': 'raw turkey breast slices on butcher paper', 'Schnitzel': 'two raw pork cutlets on butcher paper',
  'Bratwurst': 'two raw bratwurst sausages', 'Wiener Würstchen': 'a pair of thin frankfurter sausages', 'Salami': 'a salami with a few slices', 'Schinken': 'a piece of cured ham with slices',
  'Kochschinken': 'a fanned stack of cooked ham slices', 'Speck': 'a piece of bacon with strips', 'Leberwurst': 'a liver sausage with one slice cut', 'Lachs': 'a raw salmon fillet',
  'Thunfisch': 'a plain tuna can without label, opened', 'Fischstäbchen': 'a few breaded fish fingers', 'Garnelen': 'a small pile of cooked shrimp',
  'Rindfleisch': 'a raw piece of beef for braising on butcher paper', 'Gulasch': 'raw beef goulash cubes on butcher paper', 'Rinderrouladen': 'thin raw beef roulade slices on butcher paper', 'Steak': 'a raw marbled rib eye steak on butcher paper',
  'Schweinebauch': 'a raw piece of pork belly on butcher paper', 'Schweinefilet': 'a raw pork tenderloin on butcher paper', 'Koteletts': 'two raw pork chops on butcher paper', 'Nackensteaks': 'two raw marinated pork neck steaks',
  'Spareribs': 'a rack of raw pork spare ribs', 'Hähnchen': 'a whole raw chicken', 'Chicken Wings': 'raw chicken wings', 'Hähnchengeschnetzeltes': 'raw chicken strips on butcher paper',
  'Lammkoteletts': 'raw lamb chops', 'Leberkäse': 'a thick slice of leberkaese', 'Frikadellen': 'a few cooked german meatballs', 'Mett': 'a bowl of seasoned raw minced pork with onion rings',
  'Cabanossi': 'a few thin cabanossi sausages', 'Mortadella': 'a few slices of mortadella', 'Chorizo': 'a chorizo sausage with slices', 'Weißwürste': 'two white veal sausages',
  'Nürnberger Würstchen': 'several small grilled sausages', 'Geflügelwurst': 'a few slices of poultry sausage', 'Forelle': 'a whole raw trout', 'Kabeljau': 'a raw cod fillet',
  'Seelachs': 'a raw pollock fillet', 'Räucherlachs': 'slices of smoked salmon', 'Hering': 'a few pickled herring fillets with onion', 'Makrele': 'a smoked mackerel',
  'Sardinen': 'an opened plain tin of sardines without label', 'Matjes': 'two matjes herring fillets', 'Muscheln': 'a small heap of black mussels', 'Calamari': 'a few breaded calamari rings',
  'Surimi': 'a few surimi crab sticks', 'Tofu': 'a block of tofu with one slice cut', 'Vegane Würstchen': 'a few plant-based sausages', 'Veggie-Burger': 'two plant-based burger patties',
 },
 'Nudeln, Reis & Konserven': {
  'Spaghetti': 'a bundle of dry spaghetti', 'Penne': 'a small pile of dry penne', 'Fusilli': 'a small pile of dry fusilli', 'Lasagneplatten': 'a stack of dry lasagna sheets',
  'Spätzle': 'a small bowl of egg spaetzle', 'Reis': 'a small bowl of uncooked white rice', 'Basmatireis': 'a small pile of uncooked basmati rice', 'Couscous': 'a small bowl of couscous',
  'Linsen': 'a small bowl of dry brown lentils', 'Kichererbsen': 'a small bowl of chickpeas', 'Kidneybohnen': 'a small bowl of red kidney beans', 'Mais (Dose)': 'an opened plain can of sweet corn without label',
  'Passierte Tomaten': 'a glass bottle of tomato passata without label', 'Gehackte Tomaten': 'an opened plain can of chopped tomatoes without label', 'Tomatenmark': 'a plain red tube of tomato paste without text', 'Kokosmilch': 'an opened plain can of coconut milk without label and half a coconut',
  'Brühe': 'a small bowl of clear broth with bouillon cubes', 'Ravioli': 'a few fresh ravioli',
  'Tagliatelle': 'a few nests of dry tagliatelle', 'Makkaroni': 'a small pile of dry macaroni', 'Farfalle': 'a small pile of dry farfalle', 'Tortellini': 'a small heap of fresh tortellini',
  'Gnocchi': 'a small heap of potato gnocchi', 'Glasnudeln': 'a bundle of glass noodles', 'Mie-Nudeln': 'a block of dried asian egg noodles', 'Risottoreis': 'a small bowl of arborio rice',
  'Bulgur': 'a small bowl of bulgur', 'Quinoa': 'a small bowl of quinoa', 'Polenta': 'a small bowl of polenta meal', 'Weiße Bohnen': 'a small bowl of white beans',
  'Sauerkraut': 'an opened glass jar of sauerkraut without label', 'Rotkohl (Glas)': 'a glass jar of braised red cabbage without label', 'Gewürzgurken': 'a glass jar of pickled gherkins without label', 'Rote Bete (Glas)': 'a glass jar of sliced pickled beetroot without label',
  'Champignons (Dose)': 'an opened plain can of sliced mushrooms without label', 'Pfirsiche (Dose)': 'an opened plain can of peach halves without label', 'Ananas (Dose)': 'an opened plain can of pineapple rings without label', 'Apfelmus': 'a glass jar of apple sauce without label',
  'Tomatensoße': 'a glass jar of tomato pasta sauce without label', 'Pesto': 'a small glass jar of green pesto without label', 'Eintopf': 'an opened plain can of hearty stew without label', 'Tütensuppe': 'a plain soup sachet without text next to a bowl of noodle soup',
  'Instant-Nudeln': 'a plain cup of instant noodles without text', 'Kartoffelpüree': 'a bowl of mashed potatoes', 'Kartoffelknödel': 'a few potato dumplings', 'Semmelknödel': 'a few bread dumplings',
  'Kapern': 'a small glass jar of capers without label', 'Getrocknete Tomaten': 'a small jar of sun-dried tomatoes in oil without label', 'Jalapeños': 'a small glass jar of sliced green jalapeños without label',
 },
 'Backen & Gewürze': {
  'Mehl': 'a plain paper bag of flour without text, with a little flour spilled', 'Zucker': 'a small bowl of white sugar', 'Puderzucker': 'a small bowl of powdered sugar', 'Backpulver': 'a small plain paper sachet without text and a spoon of baking powder',
  'Hefe': 'a cube of fresh yeast', 'Vanillezucker': 'vanilla pods next to a small bowl of sugar', 'Speisestärke': 'a small bowl of white corn starch', 'Salz': 'a glass salt shaker',
  'Pfeffer': 'a wooden pepper mill and peppercorns', 'Paprikapulver': 'a small bowl of red paprika powder', 'Curry': 'a small bowl of yellow curry powder', 'Oregano': 'a small bowl of dried oregano',
  'Zimt': 'cinnamon sticks', 'Öl': 'a clear glass bottle of sunflower oil without label', 'Olivenöl': 'a dark glass bottle of olive oil without label and two olives', 'Essig': 'a glass bottle of vinegar without label',
  'Senf': 'a small glass jar of mustard without label', 'Ketchup': 'a plain red squeeze bottle without text', 'Mayonnaise': 'a small glass jar of mayonnaise without label', 'Sojasoße': 'a small bottle of soy sauce without label',
  'Honig': 'a glass jar of honey with a wooden dipper',
  'Dinkelmehl': 'a small bowl of spelt flour with a few spelt grains', 'Brauner Zucker': 'a small bowl of brown cane sugar', 'Gelierzucker': 'a small bowl of jam sugar next to fresh strawberries', 'Trockenhefe': 'a few small plain sachets of dry yeast without text',
  'Schokotropfen': 'a small bowl of chocolate chips', 'Kakaopulver': 'a small bowl of cocoa powder', 'Mandeln': 'a small bowl of almonds', 'Haselnüsse': 'a small bowl of hazelnuts',
  'Walnüsse': 'a few walnuts, one cracked', 'Gemahlene Mandeln': 'a small bowl of ground almonds', 'Kokosraspeln': 'a small bowl of desiccated coconut', 'Rosinen': 'a small bowl of raisins',
  'Streusel': 'a small bowl of colorful sugar sprinkles', 'Puddingpulver': 'a plain paper sachet without text next to a small bowl of vanilla pudding', 'Gelatine': 'a few clear gelatin sheets', 'Muskatnuss': 'whole nutmegs and a small grater',
  'Kreuzkümmel': 'a small bowl of cumin seeds', 'Chiliflocken': 'a small bowl of red chili flakes', 'Lorbeerblätter': 'a few dried bay leaves', 'Kräuter der Provence': 'a small bowl of dried herb mix',
  'Rapsöl': 'a glass bottle of golden rapeseed oil without label', 'Balsamico': 'a dark bottle of balsamic vinegar without label', 'Remoulade': 'a small glass jar of remoulade sauce without label', 'Grillsoße': 'a glass bottle of barbecue sauce without label',
  'Meerrettich': 'a small glass jar of grated horseradish without label', 'Ahornsirup': 'a glass bottle of maple syrup without label', 'Sambal Oelek': 'a small glass jar of red chili paste without label', 'Salatdressing': 'a glass bottle of creamy salad dressing without label',
  'Kurkuma': 'a small plain jar of turmeric powder',
  'Ingwerpulver': 'a small plain jar of ginger powder',
  'Knoblauchpulver': 'a small plain jar of garlic powder',
  'Zwiebelpulver': 'a small plain jar of onion powder',
  'Chilipulver': 'a small plain jar of chili powder',
  'Cayennepfeffer': 'a small plain jar of cayenne pepper',
  'Paprika rosenscharf': 'a small plain jar of hot paprika powder',
  'Geräuchertes Paprikapulver': 'a small plain jar of smoked paprika powder',
  'Koriandersamen': 'a small plain jar of coriander seeds',
  'Kümmel': 'a small plain jar of caraway seeds',
  'Fenchelsamen': 'a small plain jar of fennel seeds',
  'Anis': 'a small plain jar of star anise',
  'Kardamom': 'a small plain jar of cardamom pods',
  'Nelken': 'a small plain jar of whole cloves',
  'Piment': 'a small plain jar of allspice berries',
  'Wacholderbeeren': 'a small plain jar of juniper berries',
  'Majoran': 'a small plain jar of dried marjoram',
  'Thymian getrocknet': 'a small plain jar of dried thyme',
  'Rosmarin getrocknet': 'a small plain jar of dried rosemary',
  'Basilikum getrocknet': 'a small plain jar of dried basil',
  'Salbei': 'a small plain jar of dried sage',
  'Bohnenkraut': 'a small plain jar of dried savory',
  'Estragon': 'a small plain jar of dried tarragon',
  'Dill getrocknet': 'a small plain jar of dried dill',
  'Petersilie getrocknet': 'a small plain jar of dried parsley',
  'Schnittlauch getrocknet': 'a small plain jar of dried chives',
  'Liebstöckel': 'a small plain jar of dried lovage',
  'Bärlauch getrocknet': 'a small plain jar of dried wild garlic',
  'Zimtstangen': 'a small plain jar of cinnamon sticks',
  'Vanilleschoten': 'a small plain jar of vanilla pods',
  'Gemahlener Zimt': 'a small plain jar of ground cinnamon',
  'Sesam': 'a small plain jar of sesame seeds',
  'Mohn': 'a small plain jar of poppy seeds',
  'Leinsamen': 'a small plain jar of flaxseeds',
  'Pfeffer schwarz': 'a small plain jar of black peppercorns',
  'Pfeffer weiß': 'a small plain jar of white peppercorns',
  'Pfeffer bunt': 'a small plain jar of mixed peppercorns',
  'Pfeffer grün': 'a small plain jar of green peppercorns',
  'Zitronenpfeffer': 'a small plain jar of lemon pepper',
  'Meersalz': 'a small plain jar of coarse sea salt',
  'Jodsalz': 'a small plain jar of table salt',
  'Kräutersalz': 'a small plain jar of herb salt',
  'Knoblauchsalz': 'a small plain jar of garlic salt',
  'Fleur de Sel': 'a small plain jar of fleur de sel',
  'Himalayasalz': 'a small plain jar of pink himalayan salt',
  'Pommessalz': 'a small plain jar of seasoned fries salt',
  'Currypulver': 'a small plain jar of curry powder',
  'Garam Masala': 'a small plain jar of garam masala',
  'Ras el Hanout': 'a small plain jar of ras el hanout',
  'Tandoori Masala': 'a small plain jar of tandoori masala',
  'Italienische Kräuter': 'a small plain jar of italian herb mix',
  'Pizzagewürz': 'a small plain jar of pizza seasoning',
  'Spaghettigewürz': 'a small plain jar of spaghetti seasoning',
  'Grillgewürz': 'a small plain jar of barbecue rub',
  'Steakgewürz': 'a small plain jar of steak seasoning',
  'Gyrosgewürz': 'a small plain jar of gyros seasoning',
  'Hackfleischgewürz': 'a small plain jar of minced meat seasoning',
  'Geflügelgewürz': 'a small plain jar of poultry seasoning',
  'Fischgewürz': 'a small plain jar of fish seasoning',
  'Kartoffelgewürz': 'a small plain jar of potato seasoning',
  'Gulaschgewürz': 'a small plain jar of goulash seasoning',
  'Fajitagewürz': 'a small plain jar of fajita seasoning',
  'Chili con Carne Gewürz': 'a small plain jar of chili con carne seasoning',
  'Salatgewürz': 'a small plain jar of salad seasoning',
  'Suppengewürz': 'a small plain jar of soup seasoning',
  'Gemüsebrühe': 'a small plain jar of vegetable stock powder',
  'Hühnerbrühe': 'a small plain jar of chicken stock powder',
  'Rinderbrühe': 'a small plain jar of beef stock powder',
  'Lebkuchengewürz': 'a small plain jar of gingerbread spice',
  'Spekulatiusgewürz': 'a small plain jar of speculoos spice',
  'Glühweingewürz': 'a small plain jar of mulled wine spices',
  'Zimtzucker': 'a small plain jar of cinnamon sugar',
  'Maggi': 'a small plain jar of a seasoning sauce bottle',
  'Tafelwürze': 'a small plain jar of a seasoning sauce bottle',
 },
 'Frühstück': {
  'Müsli': 'a bowl of muesli', 'Haferflocken': 'a small bowl of rolled oats', 'Cornflakes': 'a bowl of cornflakes', 'Marmelade': 'a glass jar of strawberry jam without label',
  'Nutella': 'a glass jar of hazelnut chocolate spread without label', 'Erdnussbutter': 'a glass jar of peanut butter without label', 'Kaffee': 'a plain bag of ground coffee without text', 'Kaffeebohnen': 'a small pile of roasted coffee beans',
  'Tee': 'a cup of tea with a tea bag', 'Kakao': 'a mug of hot cocoa',
  'Granola': 'a bowl of crunchy granola', 'Schoko-Müsli': 'a bowl of chocolate cereal', 'Instantkaffee': 'a small glass jar of instant coffee without label', 'Kaffeepads': 'a few round coffee pads',
  'Kaffeekapseln': 'a few colorful coffee capsules without text', 'Espresso': 'a small cup of espresso', 'Kräutertee': 'a glass cup of herbal tea with fresh mint', 'Grüner Tee': 'a cup of green tea',
  'Früchtetee': 'a glass cup of red fruit tea', 'Kaffeesahne': 'a few small coffee creamer portion cups without text',
 },
 'Süßes & Knabbern': {
  'Schokolade': 'a bar of dark chocolate, partly unwrapped, plain wrapper without text', 'Kekse': 'a small stack of round cookies', 'Gummibärchen': 'a small pile of colorful gummy bears', 'Chips': 'a small bowl of potato chips',
  'Salzstangen': 'a bundle of salted pretzel sticks', 'Nüsse': 'a small bowl of mixed nuts', 'Popcorn': 'a small bowl of popcorn', 'Eis': 'a waffle cone with two scoops of ice cream', 'Kuchen': 'a slice of marble cake',
  'Pralinen': 'a small open box of assorted chocolates', 'Schokoriegel': 'a few chocolate bars, one broken to show caramel', 'Weiße Schokolade': 'a bar of white chocolate, partly unwrapped', 'Vollmilchschokolade': 'a bar of milk chocolate, partly unwrapped, plain wrapper without text',
  'Lakritz': 'a small heap of black licorice', 'Bonbons': 'a small heap of wrapped hard candies', 'Kaugummi': 'a few white chewing gum pellets', 'Marshmallows': 'a small bowl of pink and white marshmallows',
  'Lebkuchen': 'a few chocolate glazed gingerbread cookies', 'Spekulatius': 'a few embossed spiced shortcrust cookies', 'Butterkekse': 'a stack of rectangular butter biscuits', 'Reiswaffeln': 'a stack of rice cakes',
  'Müsliriegel': 'a few granola bars', 'Erdnüsse': 'a small bowl of roasted peanuts', 'Cracker': 'a few savory crackers', 'Tortillachips': 'a small bowl of tortilla chips',
  'Erdnussflips': 'a small bowl of peanut puffs', 'Studentenfutter': 'a small bowl of trail mix with nuts and raisins', 'Trockenobst': 'a small bowl of dried apricots and dried fruit', 'Fruchtgummi': 'a small pile of colorful fruit gum shapes',
  'Schokoküsse': 'a few chocolate coated marshmallow treats', 'Torte': 'a slice of cream layer cake with berries', 'Eis am Stiel': 'a chocolate coated ice cream bar on a stick', 'Eiscreme': 'a plain tub of vanilla ice cream without text with a scoop',
 },
 'Getränke': {
  'Wasser': 'a clear plastic water bottle without label', 'Mineralwasser Still - Quelle Löningen': 'a clear plastic water bottle without label', 'Saskia Mineralwasser Medium': 'a clear plastic water bottle without label', 'Sprudel': 'a glass bottle of sparkling water without label', 'Apfelsaft': 'a glass bottle of apple juice without label', 'Orangensaft': 'a glass of orange juice', 'Saft': 'a glass bottle of fruit juice without label',
  'Apfelschorle': 'a glass of apple spritzer with bubbles', 'Cola': 'a glass bottle of cola without label', 'Limonade': 'a glass of lemonade with a lemon slice', 'Bier': 'a brown beer bottle without label',
  'Wein': 'a bottle of red wine without label', 'Sekt': 'a bottle of sparkling wine without label',
  'Energydrink': 'a slim tall aluminum energy drink can without any logo or text, silver and blue', 'Eistee': 'a glass of iced tea with ice and a lemon slice', 'Tonic Water': 'a small glass bottle of tonic water without label', 'Multivitaminsaft': 'a glass of orange-yellow multivitamin juice',
  'Traubensaft': 'a glass bottle of red grape juice without label', 'Kirschsaft': 'a glass of dark cherry juice', 'Smoothie': 'a small bottle of green smoothie without label', 'Sportgetränk': 'a plastic sports drink bottle without label, blue liquid',
  'Radler': 'a glass of shandy beer with foam', 'Alkoholfreies Bier': 'a green beer bottle without label', 'Weißbier': 'a tall glass of wheat beer with foam', 'Weißwein': 'a bottle of white wine without label',
  'Rosé': 'a bottle of rosé wine without label', 'Whisky': 'a bottle of whisky without label', 'Wodka': 'a bottle of clear vodka without label', 'Rum': 'a bottle of dark rum without label',
  'Gin': 'a bottle of gin without label with juniper berries', 'Likör': 'a small bottle of liqueur without label', 'Glühwein': 'a mug of mulled wine with an orange slice and cinnamon', 'Sirup': 'a glass bottle of red fruit syrup without label',
  'Getränkedosen': 'two plain aluminum soda cans without text',
 },
 'Tiefkühl': {
  'Pizza': 'a frozen pizza', 'Pommes': 'a small pile of french fries', 'TK-Gemüse': 'a small heap of frozen mixed vegetables with frost', 'TK-Spinat': 'a few frozen spinach portions with frost',
  'Erbsen': 'a small bowl of green peas', 'Kroketten': 'a few potato croquettes', 'Fischfilet': 'a breaded fish fillet', 'Eiswürfel': 'a few ice cubes',
  'TK-Beeren': 'frozen mixed berries with frost', 'Lasagne': 'a portion of baked lasagna', 'Blätterteig': 'a sheet of puff pastry partly unrolled', 'Pizzateig': 'a rolled out pizza dough',
  'Frühlingsrollen': 'a few golden spring rolls', 'Chicken Nuggets': 'a few chicken nuggets', 'Kartoffelpuffer': 'a few golden potato pancakes', 'Kartoffelecken': 'a small pile of potato wedges',
  'Schlemmerfilet': 'a baked fish fillet with golden crust', 'TK-Kräuter': 'a small pile of frozen chopped herbs with frost',
 },
 'Haushalt': {
  'Spülmittel': 'a plain green dish soap bottle without text', 'Spülmaschinentabs': 'a few dishwasher tablets', 'Waschmittel': 'a plain laundry detergent bottle without text', 'Weichspüler': 'a plain light blue fabric softener bottle without text',
  'Küchenrolle': 'two rolls of kitchen paper towels', 'Toilettenpapier': 'a stack of three toilet paper rolls', 'Taschentücher': 'a plain box of tissues without text', 'Müllbeutel': 'a roll of black garbage bags',
  'Alufolie': 'a roll of aluminum foil, partly unrolled', 'Frischhaltefolie': 'a roll of cling film', 'Backpapier': 'a roll of baking paper, partly unrolled', 'Gefrierbeutel': 'a few clear freezer bags',
  'Schwämme': 'two kitchen sponges, yellow and green', 'Batterien': 'four AA batteries without branding', 'Kerzen': 'three white candles',
  'Allzweckreiniger': 'a plain white spray bottle of all-purpose cleaner without text', 'Glasreiniger': 'a plain spray bottle with blue liquid without text', 'WC-Reiniger': 'a plain toilet cleaner bottle with angled neck without text', 'Entkalker': 'a plain small bottle of descaler without text',
  'Klarspüler': 'a small plain bottle of rinse aid without text', 'Spülmaschinensalz': 'a small heap of coarse dishwasher salt', 'Putzlappen': 'a few folded microfiber cloths in different colors', 'Servietten': 'a stack of white paper napkins',
  'Pappteller': 'a stack of white paper plates', 'Feuerzeug': 'a plain lighter', 'Streichhölzer': 'a small box of matches with a few matches', 'Teelichter': 'a few tea light candles',
  'Glühbirne': 'an LED light bulb', 'Klebeband': 'a roll of clear adhesive tape', 'Kaffeefilter': 'a few paper coffee filters', 'Handseife': 'a plain pump bottle of hand soap without text',
  'Staubsaugerbeutel': 'a plain vacuum cleaner bag', 'Grillkohle': 'a small pile of charcoal briquettes', 'Wäscheklammern': 'a few wooden clothes pegs', 'Gummihandschuhe': 'a pair of yellow rubber gloves',
 },
 'Drogerie': {
  'Zahnpasta': 'a plain toothpaste tube without text', 'Zahnbürste': 'a toothbrush', 'Duschgel': 'a plain shower gel bottle without text', 'Shampoo': 'a plain shampoo bottle without text',
  'Spülung': 'a plain conditioner bottle without text', 'Deo': 'a plain deodorant spray can without text', 'Seife': 'a bar of soap', 'Handcreme': 'a plain hand cream tube without text',
  'Sonnencreme': 'a plain sunscreen bottle without text', 'Rasierer': 'a razor', 'Wattepads': 'a small stack of cotton pads', 'Pflaster': 'a few adhesive bandages',
  'Zahnseide': 'a small dental floss container', 'Mundspülung': 'a plain bottle of blue mouthwash without label', 'Bodylotion': 'a plain pump bottle of body lotion without text', 'Gesichtscreme': 'a small plain jar of face cream without text',
  'Lippenpflege': 'a lip balm stick', 'Wattestäbchen': 'a few cotton swabs', 'Rasierschaum': 'a plain can of shaving foam without text and some foam', 'Damenbinden': 'a few individually wrapped sanitary pads',
  'Tampons': 'a few tampons', 'Haargel': 'a small plain tub of hair gel without text', 'Haarspray': 'a plain hairspray can without text', 'Feuchttücher': 'a plain pack of wet wipes without text with one wipe pulled out',
  'Desinfektionsmittel': 'a plain hand sanitizer bottle without text', 'Vitamine': 'a small plain bottle of vitamin pills without label with a few pills', 'Schmerztabletten': 'a blister pack of white tablets without text', 'Hustenbonbons': 'a few wrapped cough drops',
  'Aufsteckbürsten': 'a few electric toothbrush replacement heads', 'Nagelfeile': 'a nail file',
 },
 'Baby': {
  'Windeln': 'a stack of white baby diapers', 'Babybrei': 'a small glass jar of baby food purée without label with a spoon', 'Babymilch': 'a baby bottle with milk', 'Babytücher': 'a plain pack of baby wipes without text',
  'Schnuller': 'a baby pacifier',
 },
 'Tier': {
  'Katzenfutter': 'a bowl of wet cat food', 'Hundefutter': 'a bowl of dry dog food kibble', 'Katzenstreu': 'a small heap of cat litter', 'Hundeleckerli': 'a few bone-shaped dog treats',
  'Vogelfutter': 'a small bowl of birdseed', 'Kauknochen': 'a white chew bone for dogs',
 },
}

# Zusätzliche Wörter (Zimt-/Churros-Cerealien anderer Hersteller u. a.), kommen zu ALIASE und MARKEN dazu
EXTRA = {'Zimt':['Geflügelgewürz','Geflügel Gewürz','Geflügelgewürzmischung','Hühnchengewürz','Hühnergewürz','Hähnchen Gewürz','Hähnchengewürzmischung','Poultry Gewürz','Chickengewürz'], 'Energydrink':['Kong Strong','Kong Strong Energydrink','Kong Strong Energy','Kongstrong'], 'Waschmittel':['Super Weiss','Super Weiß','Super Weiss Sofort Boost Effekt'], 'Toastbrot':['Toasties','Toastie','Tosties','Tostie','Toasty','Toastys','Golden Toast Toasties','Toasties Brötchen'], 'Mozzarella': ['Mozzarela','Mozarela','Mozerella','Mini Mozarella','Mini Mozzarela','Mini Mozarela','Mini Mozerella','Mini Mozzerella','Mozzerella','Mozzarellini','Mozzarella Mini','Mozzarella Minis'], 'Schoko-Müsli':['Cini Minis Churros','Nestlé Cini Minis','Nestle Cini Minis','Nestlé Cini Minis Churros','Nestle Cini Minis Churros','Cini Minis Cerealien','Zimt Cerealien','Zimtcerealien','Zimt Chips','Zimtchips','Zimties','Zimt Flakes','Zimt Knusper','Zimtknusper','Zimt Churros','Churros Cerealien','Cinnamon Churros','Cinnamon Toast Crunch','Zimt Toasties']}

# Persönliche Wörter der Familie: werden beim Eintragen gleich durch den richtigen Artikel ersetzt (ERSATZ, siehe katalog.js)
ERSATZ = {'Anni Wasser': 'Mineralwasser Still - Quelle Löningen', 'Annis Wasser': 'Mineralwasser Still - Quelle Löningen', 'Hase Wasser': 'Mineralwasser Still - Quelle Löningen', 'Hasen Wasser': 'Mineralwasser Still - Quelle Löningen', 'Annett Wasser': 'Mineralwasser Still - Quelle Löningen', 'Annetts Wasser': 'Mineralwasser Still - Quelle Löningen', 'Lilli Wasser': 'Saskia Mineralwasser Medium', 'Lillis Wasser': 'Saskia Mineralwasser Medium', 'Lillien Wasser': 'Saskia Mineralwasser Medium', 'Lilliens Wasser': 'Saskia Mineralwasser Medium', 'Lilly Wasser': 'Saskia Mineralwasser Medium'}

# Markennamen und andere Wörter -> Katalogartikel (für Bild und Kategorie). Angezeigt wird, was getippt wurde.
ALIASE = {
 'Mineralwasser Still - Quelle Löningen': ['Anni Wasser','Annis Wasser','Hase Wasser','Hasen Wasser','Annett Wasser','Annetts Wasser','Quelle Löningen'],
 'Saskia Mineralwasser Medium': ['Lilli Wasser','Lillis Wasser','Lillien Wasser','Lilliens Wasser','Lilly Wasser','Saskia Wasser','Saskia Medium'],
 'Energydrink': ['Red Bull', 'RedBull', 'Monster', 'Monster Energy', 'Rockstar', 'Energy', 'Energy Drink', 'Effect'],
 'Cola': ['Coca-Cola', 'Coca Cola', 'Coke', 'Pepsi', 'Spezi', 'Mezzo Mix', 'Fritz-Kola', 'Afri Cola'],
 'Limonade': ['Fanta', 'Sprite', '7up', 'Bionade', 'Club-Mate', 'Mate', 'Brause', 'Zitronenlimonade'],
 'Orangensaft': ['O-Saft', 'Valensina', 'Hohes C', 'Capri-Sun', 'Capri Sonne'],
 'Multivitaminsaft': ['Granini', 'ACE-Saft', 'Multivitamin'],
 'Eistee': ['Lipton', 'Fuze Tea', 'Pfanner', 'Ice Tea'],
 'Sportgetränk': ['Gatorade', 'Powerade', 'Isostar'],
 'Tonic Water': ['Schweppes', 'Bitter Lemon', 'Ginger Ale'],
 'Wasser': ['Stilles Wasser', 'Volvic', 'Evian', 'Vittel'],
 'Sprudel': ['Mineralwasser', 'Sprudelwasser', 'Gerolsteiner', 'Adelholzener', 'Selters', 'Medium'],
 'Apfelschorle': ['Apfelsaftschorle', 'Schorle'],
 'Bier': ['Pils', 'Krombacher', 'Beck’s', 'Becks', 'Bitburger', 'Warsteiner', 'Heineken', 'Veltins', 'Radeberger', 'Helles', 'Export'],
 'Weißbier': ['Hefeweizen', 'Weizen', 'Erdinger', 'Paulaner', 'Franziskaner'],
 'Wein': ['Rotwein'],
 'Sekt': ['Prosecco', 'Champagner', 'Rotkäppchen', 'Crémant'],
 'Likör': ['Jägermeister', 'Aperol', 'Baileys', 'Amaretto', 'Schnaps', 'Korn'],
 'Rum': ['Bacardi', 'Captain Morgan'], 'Wodka': ['Absolut', 'Smirnoff', 'Vodka'], 'Whisky': ['Jack Daniels', 'Johnnie Walker', 'Whiskey'],
 'Schokolade': ['Milka', 'Ritter Sport', 'Lindt', 'Kinder Schokolade', 'Zartbitterschokolade'],
 'Schokoriegel': ['Snickers', 'Mars', 'Twix', 'KitKat', 'Bounty', 'Duplo', 'Kinder Riegel', 'Kinderriegel', 'Hanuta', 'Knoppers', 'Pick Up', 'Milky Way', 'Balisto'],
 'Pralinen': ['Ferrero Rocher', 'Merci', 'Raffaello', 'Mon Chéri', 'Toffifee'],
 'Gummibärchen': ['Haribo', 'Goldbären', 'Gummibären'],
 'Fruchtgummi': ['Fruchtgummis', 'Katjes', 'Weingummi'],
 'Bonbons': ['Mentos', 'Tic Tac', 'Werther’s', 'Werthers', 'Lutscher'],
 'Chips': ['Pringles', 'Funny-Frisch', 'Lay’s', 'Lays', 'Kartoffelchips', 'Crunchips'],
 'Tortillachips': ['Nachos', 'Doritos'],
 'Butterkekse': ['Leibniz', 'Leibniz Kekse'],
 'Kekse': ['Oreo', 'Prinzenrolle', 'Plätzchen', 'Cookies'],
 'Kuchen': ['Milchschnitte', 'Kinder Pingui', 'Rührkuchen', 'Marmorkuchen'],
 'Eis am Stiel': ['Magnum', 'Langnese', 'Calippo', 'Wassereis'],
 'Eiscreme': ['Ben & Jerry’s', 'Ben & Jerrys', 'Häagen-Dazs', 'Speiseeis', 'Eispackung'],
 'Nutella': ['Nussnougatcreme', 'Nuss-Nougat-Creme', 'Schokocreme', 'Nusspli'],
 'Frischkäse': ['Philadelphia', 'Bresso', 'Exquisa'],
 'Joghurt': ['Almighurt', 'Activia', 'Ehrmann', 'Fruchtjoghurt', 'Jogurt', 'Yoghurt'],
 'Trinkjoghurt': ['Actimel', 'Yakult'],
 'Milch': ['Vollmilch', 'H-Milch', 'Frischmilch', 'Müllermilch', 'Weihenstephan'],
 'Kondensmilch': ['Bärenmarke', 'Dosenmilch', 'Glücksklee'],
 'Butter': ['Kerrygold', 'Landliebe Butter', 'Süßrahmbutter'],
 'Margarine': ['Rama', 'Lätta', 'Becel'],
 'Sahne': ['Schlagsahne', 'Kochsahne'],
 'Käse': ['Leerdammer', 'Bergkäse', 'Hartkäse'],
 'Käseaufschnitt': ['Käsescheiben', 'Scheibenkäse'],
 'Spaghetti': ['Barilla', 'Miracoli', 'Mirácoli', 'Nudeln', 'Pasta'],
 'Instant-Nudeln': ['5 Minuten Terrine', 'Yum Yum', 'Ramen', 'Fertignudeln'],
 'Reis': ['Uncle Ben’s', 'Uncle Bens', 'Langkornreis', 'Kochbeutelreis'],
 'Brühe': ['Maggi', 'Knorr', 'Gemüsebrühe', 'Hühnerbrühe', 'Rinderbrühe', 'Brühwürfel'],
 'Ketchup': ['Heinz', 'Tomatenketchup', 'Curry-Ketchup'],
 'Mayonnaise': ['Thomy', 'Mayo'],
 'Speisestärke': ['Mondamin', 'Maisstärke'],
 'Puddingpulver': ['Dr. Oetker', 'Paradiescreme'],
 'Kakao': ['Kaba', 'Nesquik', 'Trinkschokolade', 'Kakaogetränk'],
 'Cornflakes': ['Kellogg’s', 'Kelloggs', 'Frosties', 'Smacks'],
 'Schoko-Müsli': ['Choco Krispies', 'Nesquik Cerealien', 'Cini Minis', 'Cerealien'],
 'Kaffee': ['Tchibo', 'Jacobs', 'Dallmayr', 'Lavazza', 'Eduscho', 'Kaffeepulver', 'Filterkaffee'],
 'Instantkaffee': ['Nescafé', 'Nescafe', 'Löslicher Kaffee', 'Cappuccino-Pulver'],
 'Kaffeepads': ['Senseo', 'Senseo Pads'],
 'Kaffeekapseln': ['Nespresso', 'Dolce Gusto', 'Tassimo', 'Kapseln'],
 'Tee': ['Teekanne', 'Meßmer', 'Messmer', 'Schwarztee', 'Teebeutel'],
 'Kräutertee': ['Pfefferminztee', 'Kamillentee', 'Fencheltee'],
 'Toastbrot': ['Golden Toast', 'Harry Brot', 'Toast', 'Sandwichtoast'],
 'Brötchen': ['Semmeln', 'Schrippen', 'Wecken', 'Weckle', 'Brötchen zum Aufbacken'],
 'Laugenbrezeln': ['Brezel', 'Brezeln', 'Breze'],
 'Karotten': ['Möhren', 'Möhre', 'Mohrrüben', 'Rüebli'],
 'Kartoffeln': ['Erdäpfel', 'Grumbeere'],
 'Champignons': ['Champions', 'Egerlinge'],
 'Frühlingszwiebeln': ['Lauchzwiebeln'],
 'Gurke': ['Salatgurke', 'Gurken'],
 'Hackfleisch': ['Hack', 'Gehacktes', 'Rinderhack', 'Gemischtes Hack'],
 'Wiener Würstchen': ['Würstchen', 'Wiener', 'Frankfurter', 'Bockwurst'],
 'Wurst': ['Fleischwurst', 'Lyoner'],
 'Hähnchenbrust': ['Wiesenhof', 'Hühnchen', 'Hühnerbrust'],
 'Fischstäbchen': ['Iglo', 'Käpt’n Iglo', 'Käptn Iglo'],
 'Pommes': ['McCain', 'Pommes Frites', 'Fritten'],
 'Pizza': ['Wagner', 'Ristorante', 'Tiefkühlpizza', 'TK-Pizza'],
 'Gewürzgurken': ['Kühne', 'Essiggurken', 'Cornichons'],
 'Sauerkraut': ['Hengstenberg'],
 'Mais (Dose)': ['Bonduelle', 'Dosenmais'],
 'Spülmittel': ['Pril', 'Fairy', 'Spüli'],
 'Spülmaschinentabs': ['Finish', 'Somat', 'Tabs', 'Geschirrspültabs'],
 'Waschmittel': ['Persil', 'Ariel', 'Weißer Riese', 'Waschpulver', 'Colorwaschmittel', 'Vollwaschmittel'],
 'Weichspüler': ['Lenor', 'Kuschelweich', 'Vernel'],
 'Taschentücher': ['Tempo', 'Tempos', 'Kleenex', 'Papiertaschentücher'],
 'Küchenrolle': ['Zewa', 'Küchenpapier', 'Haushaltsrolle', 'Küchentücher'],
 'Toilettenpapier': ['Klopapier', 'Klorolle', 'Hakle', 'WC-Papier'],
 'Allzweckreiniger': ['Frosch', 'Meister Proper', 'Ajax', 'Badreiniger', 'Putzmittel'],
 'Glasreiniger': ['Sidolin', 'Fensterreiniger'],
 'WC-Reiniger': ['Domestos', 'WC-Ente', 'Toilettenreiniger', 'Klostein', 'WC-Steine'],
 'Entkalker': ['Calgon', 'Durgol', 'Kalkentferner'],
 'Putzlappen': ['Swiffer', 'Mikrofasertücher', 'Spültücher', 'Lappen'],
 'Batterien': ['Duracell', 'Varta', 'AA-Batterien', 'AAA-Batterien'],
 'Klebeband': ['Tesa', 'Tesafilm', 'Paketband'],
 'Kaffeefilter': ['Melitta', 'Filtertüten'],
 'Müllbeutel': ['Müllsäcke', 'Mülltüten', 'Gelbe Säcke'],
 'Backpapier': ['Backofenpapier'],
 'Alufolie': ['Alu', 'Aluminiumfolie'],
 'Zahnpasta': ['Colgate', 'Elmex', 'Signal', 'Blend-a-med', 'Aronal', 'Zahncreme'],
 'Mundspülung': ['Odol', 'Listerine'],
 'Bodylotion': ['Nivea', 'Körperlotion'],
 'Lippenpflege': ['Labello', 'Lippenbalsam'],
 'Duschgel': ['Dove', 'Duschdas', 'Duschbad', 'Axe Duschgel'],
 'Shampoo': ['Head & Shoulders', 'Schauma', 'Pantene', 'Garnier', 'Haarshampoo'],
 'Deo': ['Rexona', 'Axe', 'Deodorant', 'Deoroller'],
 'Rasierer': ['Gillette', 'Wilkinson', 'Rasierklingen'],
 'Damenbinden': ['Always', 'Slipeinlagen'],
 'Tampons': ['o.b.', 'ob'],
 'Wattestäbchen': ['Q-Tips', 'Ohrenstäbchen'],
 'Wattepads': ['Watte', 'Abschminkpads'],
 'Windeln': ['Pampers', 'Babywindeln'],
 'Babybrei': ['Hipp', 'Alete', 'Babygläschen'],
 'Babymilch': ['Aptamil', 'Milupa', 'Pre-Milch'],
 'Katzenfutter': ['Whiskas', 'Felix', 'Sheba', 'Kitekat'],
 'Hundefutter': ['Pedigree', 'Chappi', 'Frolic'],
 'Feuchttücher': ['Feuchtes Toilettenpapier'],
 'Schmerztabletten': ['Ibuprofen', 'Paracetamol', 'Aspirin', 'Tabletten'],
 'Vegane Würstchen': ['Rügenwalder', 'Veggie-Würstchen'],
 'Tofu': ['Räuchertofu', 'Seitan'],
 'Grillkohle': ['Holzkohle', 'Grillbriketts'],
 'Teelichter': ['Teelicht'],
 'Eiswürfel': ['Crushed Ice'],
 'TK-Gemüse': ['Gemüsepfanne', 'Iglo Gemüse'],
 'Lasagne': ['Fertiglasagne'],
 'Tomatensoße': ['Nudelsoße', 'Pastasoße', 'Bolognese'],
 'Pesto': ['Pesto Rosso', 'Pesto Genovese'],
 'Apfelmus': ['Apfelkompott'],
 'Honig': ['Langnese Honig', 'Waldhonig', 'Blütenhonig'],
 'Marmelade': ['Konfitüre', 'Erdbeermarmelade', 'Gelee', 'Bonne Maman', 'Zentis'],
 'Haferflocken': ['Kölln', 'Porridge', 'Haferbrei'],
 'Müsli': ['Seitenbacher', 'Knuspermüsli'],
 'Mehl': ['Weizenmehl', 'Aurora'],
 'Zucker': ['Kristallzucker', 'Südzucker'],
 'Salz': ['Speisesalz', 'Meersalz', 'Jodsalz'],
 'Olivenöl': ['Bertolli'], 'Öl': ['Sonnenblumenöl', 'Speiseöl', 'Bratöl'],
 'Senf': ['Löwensenf', 'Händlmaier', 'Mittelscharfer Senf'],
 'Essig': ['Kühne Essig', 'Branntweinessig', 'Kräuteressig'],
}

# Sorten: „Waldfruchtmarmelade“ wird zu Marmelade mit Zusatz „Waldfrucht“; im Detailfenster als Auswahl.
# Gilt in der App (docs/einkauf.js) und bei Alexa (server/alexa_lib.php), beide lesen SHOP_SORTEN aus katalog.js.
SORTEN = {
 'Marmelade': ['Erdbeere', 'Himbeere', 'Kirsche', 'Aprikose', 'Waldfrucht', 'Pflaume', 'Orange', 'Johannisbeere', 'Heidelbeere', 'Brombeere', 'Mehrfrucht', 'Quitte', 'Hagebutte', 'Pfirsich', 'Stachelbeere'],
 'Joghurt': ['Natur', 'Erdbeere', 'Kirsche', 'Pfirsich', 'Heidelbeere', 'Himbeere', 'Waldfrucht', 'Vanille', 'Stracciatella', 'Banane', 'Mango', 'Frucht'],
 'Pudding': ['Vanille', 'Schoko', 'Karamell', 'Grieß', 'Sahne'],
 'Eiscreme': ['Vanille', 'Schoko', 'Erdbeere', 'Stracciatella', 'Zitrone', 'Walnuss', 'Cookies'],
 'Chips': ['Paprika', 'gesalzen', 'Sour Cream', 'Chili', 'Essig', 'Käse', 'Barbecue'],
 'Müsli': ['Früchte', 'Schoko', 'Nuss', 'Beeren', 'Knusper', 'ohne Zucker'],
 'Tee': ['Pfefferminz', 'Kamille', 'Fenchel', 'Früchte', 'Schwarz', 'Grün', 'Ingwer', 'Rooibos', 'Salbei'],
 'Quark': ['Mager', 'Sahne', 'Kräuter', 'Frucht'],
 'Limonade': ['Zero', 'Zitrone', 'Orange', 'Holunder', 'Rhabarber', 'Ingwer'],
 'Cola': ['Zero', 'Light', 'Vanille', 'Kirsch'],
 'Energydrink': ['Zero', 'zuckerfrei'],
 'Sportgetränk': ['Zero', 'Orange', 'Zitrone'],
 'Eistee': ['Zero', 'Pfirsich', 'Zitrone'],
 'Müllbeutel': ['Schwarz', 'Gelb', 'Blau', 'Grün', 'Grau', 'Braun', 'Weiß', 'Transparent'],
 'Saft': ['Apfel', 'Orange', 'Multivitamin', 'Trauben', 'Kirsch', 'Ananas', 'Mango', 'Maracuja', 'Grapefruit', 'Birnen', 'Pfirsich', 'Rhabarber', 'Johannisbeer', 'Karotten', 'Tomaten'],
 'Brot': ['Bauern', 'Misch', 'Vollkorn', 'Roggen', 'Dinkel', 'Weizen', 'Sauerteig', 'Körner', 'Mehrkorn', 'Sonnenblumen', 'Kürbiskern', 'Kartoffel', 'Malz', 'Buttermilch', 'Land'],
}

# Weitere Namen, unter denen ein Artikel mit Sorten genannt wird („gelbe Säcke“ -> Müllbeutel · Gelb)
SORTEN_NAMEN = {'Müllbeutel': ['Müllsäcke', 'Müllsack', 'Mülltüten', 'Mülltüte', 'Säcke', 'Sack']}

if __name__ == '__main__':
    import json, os, re, unicodedata
    here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..')
    def key(name):
        k = name.strip().lower()
        for a, b in {'ä': 'a', 'ö': 'o', 'ü': 'u', 'ß': 'ss'}.items(): k = k.replace(a, b)
        k = unicodedata.normalize('NFD', k); k = ''.join(c for c in k if not unicodedata.combining(c))
        return re.sub(r'[^a-z0-9]+', '-', k).strip('-')
    names = [n for cat in KATALOG.values() for n in cat]
    dup = {n for n in names if names.count(n) > 1}; assert not dup, dup
    keys = [key(n) for n in names]; dk = {k for k in keys if keys.count(k) > 1}; assert not dk, dk
    import sys; sys.path.insert(0, here)
    from marken import MARKEN                            # große Markenliste (tools/marken.py)
    for target, al in EXTRA.items():
        ALIASE[target] = ALIASE.get(target, []) + [m for m in al if m not in ALIASE.get(target, [])]
    for target, al in MARKEN.items():
        ALIASE.setdefault(target, [])
        ALIASE[target] = ALIASE[target] + [m for m in al if m not in ALIASE[target]]
    for target, al in ALIASE.items(): assert target in names, f'Alias-Ziel fehlt im Katalog: {target}'
    alias_keys = {}
    for target, al in ALIASE.items():
        for a in al:
            if a in names: continue                      # Katalogname selbst ist kein Alias
            alias_keys[a] = target
    have = {f[:-4] for f in os.listdir(os.path.join(root, 'gemini-bilder', 'einzeln')) if f.endswith('.jpg') and not f.endswith('_t.jpg')} if os.path.isdir(os.path.join(root, 'gemini-bilder', 'einzeln')) else set()
    bilder = sorted(k for k in keys if k in have)
    js = ('// Automatisch erzeugt von tools/katalog.py – dort ändern, nicht hier.\n'
          '// Katalog der Einkaufsliste, Markennamen/Synonyme und welche Artikel ein Katalogbild haben (photos/katalog/<schluessel>.jpg).\n'
          'const SHOP_KATALOG = ' + json.dumps({c: list(v) for c, v in KATALOG.items()}, ensure_ascii=False) + ';\n'
          'const SHOP_ALIASE = ' + json.dumps(alias_keys, ensure_ascii=False) + ';\n'
          'const SHOP_ERSATZ = ' + json.dumps(ERSATZ, ensure_ascii=False) + ';\n'
          'const SHOP_BILDER = new Set(' + json.dumps(bilder) + ');\n'
          'const SHOP_SORTEN = ' + json.dumps({k: v for k, v in SORTEN.items() if k in names}, ensure_ascii=False) + ';\n'
          'const SHOP_SORTEN_NAMEN = ' + json.dumps(SORTEN_NAMEN, ensure_ascii=False) + ';\n')
    open(os.path.join(root, 'docs', 'katalog.js'), 'w', encoding='utf-8', newline='\n').write(js)
    # Gemini-Bögen für Artikel ohne Bild
    missing = [(n, en) for cat in KATALOG.values() for n, en in cat.items() if key(n) not in have]
    sheets = [missing[i:i + 16] for i in range(0, len(missing), 16)]
    start = 14
    md = ['# Weitere Bildbögen für die Einkaufsliste (Gemini-App)', '',
          'Wie beim letzten Mal: Text eines Bogens komplett in einen neuen Gemini-Chat kopieren, abschicken, Bild herunterladen',
          'und hier in den Ordner `gemini-bilder` legen. Die Reihenfolge der Bögen ist egal, die Dateinamen auch – ich ordne sie am Inhalt zu.', '']
    meta = json.load(open(os.path.join(root, 'gemini-bilder', 'boegen.json'), encoding='utf-8'))[:13]
    for k, sh in enumerate(sheets, start):
        cols = 4 if len(sh) > 4 else 2; rows = (len(sh) + cols - 1) // cols
        cells = ' '.join(f'Row {i // cols + 1}, column {i % cols + 1}: {en}.' for i, (n, en) in enumerate(sh))
        empty = rows * cols - len(sh)
        prompt = (f'Create one square photorealistic product catalog image. Divide it into an invisible grid of exactly {rows} rows and {cols} columns '
                  f'({rows * cols} equal square cells). The whole background is one plain, flat, warm cream color (hex #F3EEE5), '
                  'with no grid lines, no borders, no table surface, no text, no labels, no logos, no numbers. '
                  'Put exactly one item in each cell, centered in its cell, fully visible, filling about 70 percent of the cell, never touching or crossing into neighbouring cells. '
                  'Every item stands on the same imaginary surface with a soft natural contact shadow, lit by soft daylight from the upper left, '
                  'seen from slightly above the front, sharp focus, high-end grocery catalog style. ' + cells
                  + (f' Leave the last {empty} cell(s) completely empty.' if empty else ''))
        md += [f'## Bogen {k:02d} ({", ".join(n for n, _ in sh)})', '', '```text', prompt, '```', '']
        meta.append({'file': f'bogen-{k:02d}.jpg', 'rows': rows, 'cols': cols, 'items': [n for n, _ in sh]})
    if sheets:
        open(os.path.join(root, 'gemini-bilder', 'BOEGEN-NEU.md'), 'w', encoding='utf-8').write('\n'.join(md))
        json.dump(meta, open(os.path.join(root, 'gemini-bilder', 'boegen.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(names)} Artikel, {len(alias_keys)} Markennamen/Synonyme, {len(bilder)} mit Bild, {len(missing)} ohne Bild -> {len(sheets)} neue Bögen')
