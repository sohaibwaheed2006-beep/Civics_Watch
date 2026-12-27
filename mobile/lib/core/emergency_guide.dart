/// The emergency numbers and what to do in each disaster. In the app itself, so
/// it is there without a connection. The same words as
/// `shared/emergency-guide.json`, which the website and the emails use;
/// test/emergency_test.dart fails when the two differ.
library;

class EmergencyNumber {
  const EmergencyNumber(this.number, this.name, this.text);
  final String number;
  final String name;
  final String text;
}

const emergencyNumbers = [
  EmergencyNumber('1122', 'Rescue 1122', 'Ambulance, fire and flood rescue'),
  EmergencyNumber('115', 'Edhi', 'Ambulance'),
  EmergencyNumber('15', 'Police', 'Danger or crime'),
];

enum EmergencyKind {
  flood('Flood', 'https://www.ready.gov/floods', [
    'Move to higher ground or a higher floor now. Leave at once if the authorities tell you to.',
    'Do not walk, swim or drive through flood water. Even shallow water that flows fast can knock you down.',
    'Stay off bridges over fast water, and keep away from rivers and nullahs.',
    'If water traps you in a building, go to the highest level. Go onto the roof only if you must, and signal for help from there.',
    'Switch off the electricity if you can do it safely. Do not touch electrical equipment when you are wet or standing in water.',
    'Stay out of standing flood water afterwards too. It can be dirty and hide dangerous objects.',
  ]),
  earthquake('Earthquake', 'https://www.ready.gov/earthquakes', [
    'Expect more shaking. When it starts, drop to the ground, get under something strong, cover your head and neck, and hold on until it stops.',
    'If you are inside, stay inside while it shakes. Do not run out.',
    'Leave a damaged building when the shaking stops, and do not go back in.',
    'Outside, stay in the open, away from buildings, trees and power lines. In a car, pull over and stop.',
    'If you are trapped, cover your mouth with cloth and knock on a pipe or a wall, so that rescuers can hear you.',
    'On the coast, go inland or to higher ground as soon as the shaking stops.',
  ]),
  cyclone('Cyclone', 'https://www.ready.gov/hurricanes', [
    'If the authorities tell you to leave, leave at once.',
    'Take shelter from the wind in a strong building, in an inner room.',
    'If water rises around you, go to the highest level of the building.',
    'Do not walk, swim or drive through flood water.',
    'Do not touch electrical equipment that is wet, or while you stand in water.',
    'Follow the local authorities, also when the wind drops. Keep the phone lines free for emergencies and text your family instead.',
  ]),
  storm('Storm', 'https://www.ready.gov/thunderstorms-lightning', [
    'Go into a building or a car with a roof as soon as you hear thunder.',
    'While there is lightning, do not use running water or devices that are plugged in.',
    'Do not drive or walk through flooded roads.',
    'Keep away from weak walls and roofs, billboards, electric poles and trees that the wind can bring down.',
    'Do not go near fallen power lines. Report them at once.',
    'In the hills, watch for landslides, and never cross a road with water or mud flowing over it.',
  ]),
  heatwave('Heatwave', 'https://www.ready.gov/heat', [
    'Avoid hard work and the sun around midday. If you must go out, stay in the shade and cover your head.',
    'Drink plenty of water through the whole day.',
    'Wear loose, light clothes, and cool down with a shower or a bath.',
    'Never leave a person or an animal in a closed car.',
    'Look after children, older people and neighbours who live alone.',
    'Hot, dry skin, confusion or fainting can be heat stroke. Call 1122, move the person into the shade and put cold, wet cloths on the head and neck.',
  ]),
  snow('Snow and cold', 'https://www.ready.gov/winter-weather', [
    'Stay inside and off the roads.',
    'If your car is stuck, stay in it. Clear the snow from the exhaust pipe before you run the engine, and open a window a little.',
    'Never use a generator, a grill or a gas stove to heat a room. The gas they make has no smell and can kill.',
    'Outside, wear several layers of warm, dry clothes, and do not stay out long.',
    'Shivering, confusion or sleepiness are signs of dangerous cold. Bring the person into a warm room and warm the chest, neck and head first.',
    'In the mountains, keep off steep slopes and out of the area below them. Snow can slide down.',
  ]),
  landslide('Landslide', 'https://www.ready.gov/landslides-debris-flow', [
    'If you are in the path of a slide, move uphill as fast as you can.',
    'Never cross a road or a bridge when mud or water is flowing towards it.',
    'Keep away from river valleys and low places.',
    'Stay awake and alert while it rains hard. A stream that suddenly rises or falls is a warning sign.',
    'Stay away from the slide afterwards. More can come down.',
    'Do not walk into the slide to look for people. Tell the rescuers where they are.',
  ]),
  tsunami('Tsunami', 'https://www.ready.gov/tsunamis', [
    'Leave the coast now. Go to high ground, or as far inland as you can. Do not wait.',
    'If the ground shakes first, drop, cover your head and hold on. Go as soon as it stops.',
    'If the sea suddenly rises or draws back, leave at once, also without a warning.',
    'In a harbour, go inland. In a boat at sea, head further out.',
    'If you are in the water, hold on to something that floats.',
    'Come back only when the authorities say it is safe. Keep away from flood water and damaged buildings.',
  ]),
  wildfire('Forest fire', 'https://www.ready.gov/wildfires', [
    'Leave at once when the authorities tell you to.',
    'If you are trapped, call 1122, say where you are, and turn on lights so that rescuers can find you.',
    'If you can stay, stay inside and close one room off from the smoke outside.',
    'Keep away from hot ash, burnt trees and ground that still smokes.',
    'Go home only when the authorities say it is safe.',
  ]);

  const EmergencyKind(this.label, this.guideUrl, this.precautions);
  final String label;
  final String guideUrl;
  final List<String> precautions;

  /// Null for a disaster this version of the app does not know yet.
  static EmergencyKind? parse(Object? value) => values.where((k) => k.name == value).firstOrNull;
}
