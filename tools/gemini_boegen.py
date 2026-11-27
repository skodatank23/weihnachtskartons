# Erzeugt die Texte für die Gemini-App: Bildbögen mit 16 Einkaufsartikeln im 4x4-Raster (kostenlos mit Gemini-Abo).
# Ausgabe: gemini-bilder/BOEGEN.md (zum Kopieren) und gemini-bilder/boegen.json (welcher Artikel in welcher Zelle steht).
# Danach: tools/gemini_zerschneiden.py zerlegt die gespeicherten Bögen in Einzelbilder.
import json, os

EN = {
 'Äpfel': 'three red apples', 'Bananen': 'a bunch of yellow bananas', 'Birnen': 'two green pears', 'Orangen': 'three oranges',
 'Mandarinen': 'a few mandarins with one leaf', 'Zitronen': 'two lemons', 'Limetten': 'three limes', 'Weintrauben': 'a bunch of green grapes',
 'Erdbeeren': 'a small pile of fresh strawberries', 'Heidelbeeren': 'a small bowl of blueberries', 'Kiwis': 'two kiwis, one cut in half', 'Ananas': 'a whole pineapple',
 'Avocado': 'an avocado and one half with the pit', 'Tomaten': 'three red vine tomatoes', 'Gurke': 'one cucumber', 'Paprika': 'three bell peppers, red, yellow and green',
 'Zucchini': 'two green zucchini', 'Aubergine': 'one eggplant', 'Karotten': 'a bundle of carrots', 'Kartoffeln': 'a small pile of potatoes',
 'Süßkartoffeln': 'two sweet potatoes', 'Zwiebeln': 'three brown onions', 'Rote Zwiebeln': 'two red onions', 'Knoblauch': 'a garlic bulb and two cloves',
 'Ingwer': 'a piece of ginger root', 'Lauch': 'one leek', 'Brokkoli': 'a head of broccoli', 'Blumenkohl': 'a cauliflower head',
 'Kohlrabi': 'a kohlrabi with leaves', 'Spinat': 'a pile of fresh spinach leaves', 'Feldsalat': 'a small heap of lamb\'s lettuce', 'Eisbergsalat': 'an iceberg lettuce head',
 'Rucola': 'a small heap of arugula', 'Champignons': 'a few white button mushrooms', 'Frühlingszwiebeln': 'a bunch of spring onions', 'Radieschen': 'a bunch of radishes',
 'Mais': 'two corn cobs', 'Petersilie': 'a bunch of flat-leaf parsley', 'Schnittlauch': 'a bunch of chives', 'Basilikum': 'a basil plant in a small pot',
 'Brot': 'a round crusty loaf of bread', 'Toastbrot': 'sliced white toast bread in a plain clear bag', 'Vollkornbrot': 'a dark whole grain bread loaf with seeds, partly sliced', 'Brötchen': 'three crusty bread rolls',
 'Laugenbrezeln': 'two soft pretzels', 'Baguette': 'one baguette', 'Knäckebrot': 'a stack of crispbread', 'Croissants': 'two croissants',
 'Wraps': 'a stack of tortilla wraps', 'Zwieback': 'a stack of rusks',
 'Milch': 'a plain white milk carton without text', 'Käse': 'a wedge of cheese', 'Hafermilch': 'a plain beige oat milk carton without text', 'Butter': 'a block of butter in plain gold foil, partly opened',
 'Margarine': 'a plain tub of margarine without text', 'Sahne': 'a small plain cream carton without text', 'Schmand': 'a small plain tub of sour cream without text', 'Saure Sahne': 'a small glass of sour cream',
 'Crème fraîche': 'a small bowl of crème fraîche', 'Joghurt': 'a plain fruit yogurt cup without text', 'Naturjoghurt': 'a glass jar of plain yogurt', 'Quark': 'a plain tub of quark without text',
 'Frischkäse': 'a small plain tub of cream cheese without text', 'Mozzarella': 'a mozzarella ball on a small plate', 'Feta': 'a block of feta cheese', 'Gouda': 'a wedge of gouda with yellow rind',
 'Emmentaler': 'a wedge of swiss cheese with holes', 'Parmesan': 'a wedge of parmesan', 'Reibekäse': 'a small bowl of grated cheese', 'Käseaufschnitt': 'a fanned stack of cheese slices',
 'Eier': 'an egg carton with six brown eggs', 'Pudding': 'a vanilla pudding in a glass', 'Milchreis': 'a bowl of rice pudding with cinnamon',
 'Fleisch': 'a raw beef steak on butcher paper', 'Wurst': 'a ring of sausage', 'Aufschnitt': 'a fanned arrangement of cold cuts', 'Hackfleisch': 'raw minced meat on butcher paper',
 'Hähnchenbrust': 'two raw chicken breasts on butcher paper', 'Hähnchenschenkel': 'two raw chicken legs on butcher paper', 'Putenbrust': 'raw turkey breast slices on butcher paper', 'Schnitzel': 'two raw pork cutlets on butcher paper',
 'Bratwurst': 'two raw bratwurst sausages', 'Wiener Würstchen': 'a pair of thin frankfurter sausages', 'Salami': 'a salami with a few slices', 'Schinken': 'a piece of cured ham with slices',
 'Kochschinken': 'a fanned stack of cooked ham slices', 'Speck': 'a piece of bacon with strips', 'Leberwurst': 'a liver sausage with one slice cut', 'Lachs': 'a raw salmon fillet',
 'Thunfisch': 'a plain tuna can without label, opened', 'Fischstäbchen': 'a few breaded fish fingers', 'Garnelen': 'a small pile of cooked shrimp',
 'Spaghetti': 'a bundle of dry spaghetti', 'Penne': 'a small pile of dry penne', 'Fusilli': 'a small pile of dry fusilli', 'Lasagneplatten': 'a stack of dry lasagna sheets',
 'Spätzle': 'a small bowl of egg spaetzle', 'Reis': 'a small bowl of uncooked white rice', 'Basmatireis': 'a small pile of uncooked basmati rice', 'Couscous': 'a small bowl of couscous',
 'Linsen': 'a small bowl of dry brown lentils', 'Kichererbsen': 'a small bowl of chickpeas', 'Kidneybohnen': 'a small bowl of red kidney beans', 'Mais (Dose)': 'an opened plain can of sweet corn without label',
 'Passierte Tomaten': 'a glass bottle of tomato passata without label', 'Gehackte Tomaten': 'an opened plain can of chopped tomatoes without label', 'Tomatenmark': 'a plain red tube of tomato paste without text', 'Kokosmilch': 'an opened plain can of coconut milk without label and half a coconut',
 'Brühe': 'a small bowl of clear broth with bouillon cubes', 'Ravioli': 'a few fresh ravioli',
 'Mehl': 'a plain paper bag of flour without text, with a little flour spilled', 'Zucker': 'a small bowl of white sugar', 'Puderzucker': 'a small bowl of powdered sugar', 'Backpulver': 'a small plain paper sachet without text and a spoon of baking powder',
 'Hefe': 'a cube of fresh yeast', 'Vanillezucker': 'vanilla pods next to a small bowl of sugar', 'Speisestärke': 'a small bowl of white corn starch', 'Salz': 'a glass salt shaker',
 'Pfeffer': 'a wooden pepper mill and peppercorns', 'Paprikapulver': 'a small bowl of red paprika powder', 'Curry': 'a small bowl of yellow curry powder', 'Oregano': 'a small bowl of dried oregano',
 'Zimt': 'cinnamon sticks', 'Öl': 'a clear glass bottle of sunflower oil without label', 'Olivenöl': 'a dark glass bottle of olive oil without label and two olives', 'Essig': 'a glass bottle of vinegar without label',
 'Senf': 'a small glass jar of mustard without label', 'Ketchup': 'a plain red squeeze bottle without text', 'Mayonnaise': 'a small glass jar of mayonnaise without label', 'Sojasoße': 'a small bottle of soy sauce without label',
 'Honig': 'a glass jar of honey with a wooden dipper',
 'Müsli': 'a bowl of muesli', 'Haferflocken': 'a small bowl of rolled oats', 'Cornflakes': 'a bowl of cornflakes', 'Marmelade': 'a glass jar of strawberry jam without label',
 'Nutella': 'a glass jar of hazelnut chocolate spread without label', 'Erdnussbutter': 'a glass jar of peanut butter without label', 'Kaffee': 'a plain bag of ground coffee without text', 'Kaffeebohnen': 'a small pile of roasted coffee beans',
 'Tee': 'a cup of tea with a tea bag', 'Kakao': 'a mug of hot cocoa',
 'Schokolade': 'a bar of dark chocolate, partly unwrapped, plain wrapper without text', 'Kekse': 'a small stack of round cookies', 'Gummibärchen': 'a small pile of colorful gummy bears', 'Chips': 'a small bowl of potato chips',
 'Salzstangen': 'a bundle of salted pretzel sticks', 'Nüsse': 'a small bowl of mixed nuts', 'Popcorn': 'a small bowl of popcorn', 'Eis': 'a waffle cone with two scoops of ice cream', 'Kuchen': 'a slice of marble cake',
 'Wasser': 'a clear plastic water bottle without label', 'Sprudel': 'a glass bottle of sparkling water without label', 'Apfelsaft': 'a glass bottle of apple juice without label', 'Orangensaft': 'a glass of orange juice',
 'Apfelschorle': 'a glass of apple spritzer with bubbles', 'Cola': 'a glass bottle of cola without label', 'Limonade': 'a glass of lemonade with a lemon slice', 'Bier': 'a brown beer bottle without label',
 'Wein': 'a bottle of red wine without label', 'Sekt': 'a bottle of sparkling wine without label',
 'Pizza': 'a frozen pizza', 'Pommes': 'a small pile of french fries', 'TK-Gemüse': 'a small heap of frozen mixed vegetables with frost', 'TK-Spinat': 'a few frozen spinach portions with frost',
 'Erbsen': 'a small bowl of green peas', 'Kroketten': 'a few potato croquettes', 'Fischfilet': 'a breaded fish fillet', 'Eiswürfel': 'a few ice cubes',
 'Spülmittel': 'a plain green dish soap bottle without text', 'Spülmaschinentabs': 'a few dishwasher tablets', 'Waschmittel': 'a plain laundry detergent bottle without text', 'Weichspüler': 'a plain light blue fabric softener bottle without text',
 'Küchenrolle': 'two rolls of kitchen paper towels', 'Toilettenpapier': 'a stack of three toilet paper rolls', 'Taschentücher': 'a plain box of tissues without text', 'Müllbeutel': 'a roll of black garbage bags',
 'Alufolie': 'a roll of aluminum foil, partly unrolled', 'Frischhaltefolie': 'a roll of cling film', 'Backpapier': 'a roll of baking paper, partly unrolled', 'Gefrierbeutel': 'a few clear freezer bags',
 'Schwämme': 'two kitchen sponges, yellow and green', 'Batterien': 'four AA batteries without branding', 'Kerzen': 'three white candles',
 'Zahnpasta': 'a plain toothpaste tube without text', 'Zahnbürste': 'a toothbrush', 'Duschgel': 'a plain shower gel bottle without text', 'Shampoo': 'a plain shampoo bottle without text',
 'Spülung': 'a plain conditioner bottle without text', 'Deo': 'a plain deodorant spray can without text', 'Seife': 'a bar of soap', 'Handcreme': 'a plain hand cream tube without text',
 'Sonnencreme': 'a plain sunscreen bottle without text', 'Rasierer': 'a razor', 'Wattepads': 'a small stack of cotton pads', 'Pflaster': 'a few adhesive bandages',
}

src = open(os.path.join(os.path.dirname(__file__), '..', 'docs', 'einkauf.js'), encoding='utf-8').read()
import re
block = re.search(r'const SHOP_CATALOG = \{(.*?)\n\};', src, re.S).group(1)
items = []
for cat, names in re.findall(r"'([^']+)': '([^']+)'", block):
    items += [n.replace('_', ' ') for n in names.split(' ')]
missing = [n for n in items if n not in EN]
assert not missing, missing

out = os.path.join(os.path.dirname(__file__), '..', 'gemini-bilder')
os.makedirs(out, exist_ok=True)
sheets = [items[i:i + 16] for i in range(0, len(items), 16)]
md = ['# Bildbögen für die Einkaufsliste (Gemini-App)', '',
      'So geht es: In der Gemini-App einen neuen Chat öffnen, den Text eines Bogens komplett hineinkopieren und abschicken.',
      'Das fertige Bild herunterladen und hier in diesem Ordner als `bogen-01.png`, `bogen-02.png` … speichern (Nummer wie unten).',
      'Passt ein Bogen nicht (falsche Reihenfolge, Text im Bild, Artikel fehlen): einfach „Bitte noch einmal, genau nach Vorgabe“ schreiben.', '']
for k, sh in enumerate(sheets, 1):
    cols = 4 if len(sh) > 4 else 2
    rows = (len(sh) + cols - 1) // cols
    cells = []
    for i, n in enumerate(sh):
        cells.append(f'Row {i // cols + 1}, column {i % cols + 1}: {EN[n]}.')
    empty = rows * cols - len(sh)
    prompt = (f'Create one square photorealistic product catalog image. Divide it into an invisible grid of exactly {rows} rows and {cols} columns '
              f'({rows * cols} equal square cells). The whole background is one plain, flat, warm cream color (hex #F3EEE5), '
              'with no grid lines, no borders, no table surface, no text, no labels, no logos, no numbers. '
              'Put exactly one item in each cell, centered in its cell, fully visible, filling about 70 percent of the cell, never touching or crossing into neighbouring cells. '
              'Every item stands on the same imaginary surface with a soft natural contact shadow, lit by soft daylight from the upper left, '
              'seen from slightly above the front, sharp focus, high-end grocery catalog style. '
              + ' '.join(cells)
              + (f' Leave the last {empty} cell(s) completely empty.' if empty else ''))
    md += [f'## Bogen {k:02d} ({", ".join(sh)})', '', '```text', prompt, '```', '']
    sheets[k - 1] = {'file': f'bogen-{k:02d}.png', 'rows': rows, 'cols': cols, 'items': sh}
open(os.path.join(out, 'BOEGEN.md'), 'w', encoding='utf-8').write('\n'.join(md))
json.dump(sheets, open(os.path.join(out, 'boegen.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(items), 'Artikel,', len(sheets), 'Bögen')
