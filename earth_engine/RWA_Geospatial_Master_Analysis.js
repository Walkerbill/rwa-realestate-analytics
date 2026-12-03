
// ======================================================
// RWA PROJECT: JRC GLOBAL RIVER FLOOD DATA TEST
// ======================================================

// 1. Define the five illustrative sample properties

var properties = ee.FeatureCollection([
  ee.Feature(
    ee.Geometry.Point([-0.168, 5.606]),
    {Property_ID: 'PROP-001', Location: 'Airport Residential, Accra'}
  ),

  ee.Feature(
    ee.Geometry.Point([-1.282, 5.114]),
    {Property_ID: 'PROP-002', Location: 'Cape Coast Near UCC'}
  ),

  ee.Feature(
    ee.Geometry.Point([-1.602, 6.674]),
    {Property_ID: 'PROP-003', Location: 'Kumasi Asokwa'}
  ),

  ee.Feature(
    ee.Geometry.Point([-0.151, 5.632]),
    {Property_ID: 'PROP-004', Location: 'East Legon, Accra'}
  ),

  ee.Feature(
    ee.Geometry.Point([-1.348, 5.085]),
    {Property_ID: 'PROP-005', Location: 'Elmina Coastline'}
  )
]);

// 2. Define a search area around the properties
// Five-kilometre buffer for initial dataset discovery

var searchArea = properties.geometry().buffer(5000);

// 3. Load JRC Global River Flood Hazard Maps v2.1

var jrcFlood = ee.ImageCollection(
  'JRC/CEMS_GLOFAS/FloodHazard/v2_1'
);

// 4. Find flood data intersecting the search area

var ghanaFlood = jrcFlood.filterBounds(searchArea);

// 5. Print diagnostic information

print('RWA FLOOD DATASET TEST');

print(
  'Total images in JRC collection:',
  jrcFlood.size()
);

print(
  'Images intersecting our search area:',
  ghanaFlood.size()
);

print(
  'Sample property locations:',
  properties
);

print(
  'First available JRC image:',
  ghanaFlood.first()
);

// 6. Inspect available bands

var firstImage = ee.Image(ghanaFlood.first());

print(
  'Available flood data bands:',
  firstImage.bandNames()
);

// 7. Select 100-year return-period flood depth

var flood100 = ghanaFlood
  .select('RP100_depth')
  .mosaic();

// 8. Visualisation settings

var floodVis = {
  min: 0.1,
  max: 1,
  palette: [
    'ffffcc',
    'a1dab4',
    '41b6c4',
    '225ea8',
    '253494'
  ]
};

// 9. Display map

Map.centerObject(searchArea, 8);

Map.addLayer(
  flood100.clip(searchArea),
  floodVis,
  'JRC 100-Year River Flood Depth'
);

// Add property locations

Map.addLayer(
  properties,
  {color: 'red'},
  'RWA Sample Properties'
);

print('JRC dataset loading script completed.');

// ======================================================
// RWA PROJECT: FLOOD DEPTH EXTRACTION AT SAMPLE POINTS
// ======================================================

// 1. Define the seven flood-depth bands

var depthBands = [
  'RP10_depth',
  'RP20_depth',
  'RP50_depth',
  'RP75_depth',
  'RP100_depth',
  'RP200_depth',
  'RP500_depth'
];

// 2. Include permanent-water and spurious-depth flags

var qualityBands = [
  'permanent_water_class',
  'spurious_depth_category'
];

// 3. Select the required bands from the JRC image

// -9999 is a temporary indicator for masked/no-data pixels.
// It must NOT be interpreted as zero flood depth.

var floodExtractionImage = firstImage
  .select(depthBands.concat(qualityBands))
  .unmask(-9999);

// 4. Sample all five properties at 90m resolution

var floodSamples = floodExtractionImage.sampleRegions({
  collection: properties,

  properties: [
    'Property_ID',
    'Location'
  ],

  scale: 90,

  geometries: false,

  tileScale: 4
});

// 5. Add interpretation and data-quality flags

var interpretedSamples = floodSamples.map(function(feature) {

  var depth100 = ee.Number(
    feature.get('RP100_depth')
  );

  var permanentWater = ee.Number(
    feature.get('permanent_water_class')
  );

  var spuriousDepth = ee.Number(
    feature.get('spurious_depth_category')
  );

  var depthStatus = ee.Algorithms.If(
    depth100.neq(-9999),
    'Modelled depth value available',
    'No modelled depth value at sampled pixel'
  );

  var waterStatus = ee.Algorithms.If(
    permanentWater.eq(1),
    'Mapped permanent water pixel',
    'No permanent-water classification at sampled pixel'
  );

  var qualityStatus = ee.Algorithms.If(
    spuriousDepth.eq(1),
    'Spurious-depth warning present',
    'No spurious-depth flag'
  );

  return feature.set({
    'RP100_Sample_Status': depthStatus,
    'JRC_Permanent_Water_Status': waterStatus,
    'JRC_Depth_Quality_Status': qualityStatus
  });

});

// 6. Display the extracted results

print(
  'NUMBER OF PROPERTY SAMPLES:',
  interpretedSamples.size()
);

print(
  'JRC FLOOD-DEPTH EXTRACTION RESULTS:',
  interpretedSamples
);

// 7. Display the 100-year flood-depth band

Map.addLayer(
  firstImage.select('RP100_depth').clip(searchArea),
  {
    min: 0.1,
    max: 5,
    palette: [
      'ffffcc',
      'a1dab4',
      '41b6c4',
      '225ea8',
      '253494'
    ]
  },
  'JRC 100-Year Flood Depth - Detailed'
);

print('Flood-depth extraction completed.');
// ==========================================
// INSPECT ACTUAL FLOOD-DEPTH VALUES
// ==========================================

print(
  'EXACT JRC BAND NAMES:',
  firstImage.bandNames()
);

print(
  'FIRST PROPERTY FLOOD RESULTS:',
  interpretedSamples.first().toDictionary()
);

print(
  'ALL PROPERTY IDS:',
  interpretedSamples.aggregate_array('Property_ID')
);

print(
  '100-YEAR FLOOD DEPTHS:',
  interpretedSamples.aggregate_array('RP100_depth')
);

print(
  '100-YEAR DATA AVAILABILITY:',
  interpretedSamples.aggregate_array('RP100_Sample_Status')
);

print(
  'PERMANENT WATER FLAGS:',
  interpretedSamples.aggregate_array('permanent_water_class')
);

print(
  'FLOOD DATA QUALITY FLAGS:',
  interpretedSamples.aggregate_array('spurious_depth_category')
);

// ======================================================
// RWA: JRC FLOOD COVERAGE AROUND SAMPLE PROPERTIES
// ======================================================

// 1. Select the 100-year flood-depth band

var depth100 = firstImage.select('RP100_depth');

// 2. Create a mask indicating where flood-depth
//    observations actually exist.

var validDepthMask = depth100
  .mask()
  .rename('Valid_Flood_Pixels')
  .unmask(0, false);

// 3. Define search distances in metres

var bufferDistances = [
  500,
  1000,
  3000,
  5000
];

// 4. Function to analyse each buffer

function analyseBuffer(distance) {

  return ee.FeatureCollection(properties.map(function(property) {

    var buffer = property.geometry().buffer(distance);

    // Count pixels with available modelled flood depths
    var validCount = validDepthMask.reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: buffer,
      scale: 90,
      maxPixels: 1e7,
      tileScale: 4
    }).get('Valid_Flood_Pixels');

    // Calculate maximum, mean and count of valid flood depths
    var depthStats = depth100.reduceRegion({
      reducer: ee.Reducer.mean()
        .combine({
          reducer2: ee.Reducer.max(),
          sharedInputs: true
        })
        .combine({
          reducer2: ee.Reducer.count(),
          sharedInputs: true
        }),

      geometry: buffer,
      scale: 90,
      maxPixels: 1e7,
      tileScale: 4
    });

    var count = ee.Number(
      ee.Algorithms.If(
        validCount,
        validCount,
        0
      )
    );

    var maximumDepth = ee.Algorithms.If(
      count.gt(0),
      depthStats.get('RP100_depth_max'),
      null
    );

    var meanDepth = ee.Algorithms.If(
      count.gt(0),
      depthStats.get('RP100_depth_mean'),
      null
    );

    // Return one record for each property and distance

    return ee.Feature(null, {

      Property_ID: property.get('Property_ID'),

      Location: property.get('Location'),

      Buffer_Distance_m: distance,

      JRC_Valid_Flood_Pixel_Count: count,

      JRC_RP100_Max_Depth_m: maximumDepth,

      JRC_RP100_Mean_Depth_m: meanDepth,

      JRC_Assessment_Status: ee.Algorithms.If(
        count.gt(0),
        'MODELLED FLOOD PIXELS FOUND',
        'NO MAPPED FLOOD PIXELS IN BUFFER'
      )

    });

  }));

}

// 5. Run all four buffer assessments

var results500 = analyseBuffer(500);

var results1000 = analyseBuffer(1000);

var results3000 = analyseBuffer(3000);

var results5000 = analyseBuffer(5000);

// 6. Combine all assessment results

var floodBufferResults = results500
  .merge(results1000)
  .merge(results3000)
  .merge(results5000);

// 7. Display results

print(
  'JRC FLOOD BUFFER COVERAGE RESULTS:',
  floodBufferResults
);

print(
  'Total assessment records:',
  floodBufferResults.size()
);

// 8. Display assessment locations

Map.addLayer(
  properties,
  {color: 'red'},
  'RWA Sample Properties'
);

print('Surrounding flood coverage assessment completed.');

// ======================================================
// RWA: CORRECTED JRC FLOOD-BUFFER EXTRACTION
// ======================================================

// 1. Select 100-year flood depth

var jrcDepth100 = firstImage.select('RP100_depth');

// 2. Create a valid-pixel mask
// 1 = mapped depth pixel
// 0 = no available mapped depth pixel

var jrcValidMask = jrcDepth100
  .mask()
  .rename('valid_pixel')
  .unmask(0, false);

// 3. Define four buffer distances

var correctedDistances = [
  500,
  1000,
  3000,
  5000
];

// 4. Create an empty results collection

var correctedResults = ee.FeatureCollection([]);

// 5. Analyse each buffer distance

correctedDistances.forEach(function(distance) {

  var bufferResults = properties.map(function(property) {

    var buffer = property.geometry().buffer(distance);

    // Count valid mapped flood-depth pixels

    var validCountDictionary = jrcValidMask.reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: buffer,
      scale: 90,
      maxPixels: 1e8,
      tileScale: 4
    });

    var validCountValue = ee.Dictionary(
      validCountDictionary
    ).get('valid_pixel', 0);

    var validCount = ee.Number(validCountValue);

    // Calculate flood-depth statistics

    var depthDictionary = jrcDepth100.reduceRegion({
      reducer: ee.Reducer.mean()
        .combine({
          reducer2: ee.Reducer.max(),
          sharedInputs: true
        })
        .combine({
          reducer2: ee.Reducer.count(),
          sharedInputs: true
        }),

      geometry: buffer,
      scale: 90,
      maxPixels: 1e8,
      tileScale: 4
    });

    var depthStats = ee.Dictionary(depthDictionary);

    var depthCount = ee.Number(
      depthStats.get('RP100_depth_count', 0)
    );

    var meanDepth = ee.Algorithms.If(
      depthCount.gt(0),
      depthStats.get('RP100_depth_mean'),
      -9999
    );

    var maximumDepth = ee.Algorithms.If(
      depthCount.gt(0),
      depthStats.get('RP100_depth_max'),
      -9999
    );

    // Classify data availability, not investment risk

    var status = ee.Algorithms.If(
      depthCount.gt(0),
      'MAPPED FLOOD-DEPTH PIXELS FOUND',
      'NO VALID FLOOD-DEPTH PIXELS FOUND'
    );

    // IMPORTANT:
    // Attach attributes directly to the original feature.
    // This preserves Property_ID and Location.

    return property.set({

      'Buffer_Distance_m': distance,

      'JRC_Valid_Flood_Pixel_Count': validCount,

      'JRC_Depth_Pixel_Count': depthCount,

      'JRC_RP100_Mean_Depth_m': meanDepth,

      'JRC_RP100_Max_Depth_m': maximumDepth,

      'JRC_Assessment_Status': status

    });

  });

  correctedResults = correctedResults.merge(
    bufferResults
  );

});

// 6. Display corrected results

print(
  'CORRECTED JRC FLOOD RESULTS:',
  correctedResults
);

print(
  'NUMBER OF RECORDS:',
  correctedResults.size()
);

print(
  'RESULT TABLE COLUMNS:',
  correctedResults.first().propertyNames()
);

print(
  'PROPERTY IDS:',
  correctedResults.aggregate_array('Property_ID')
);

print(
  'BUFFER DISTANCES:',
  correctedResults.aggregate_array('Buffer_Distance_m')
);

print(
  'VALID FLOOD PIXEL COUNTS:',
  correctedResults.aggregate_array(
    'JRC_Valid_Flood_Pixel_Count'
  )
);

print(
  '100-YEAR MAXIMUM DEPTHS:',
  correctedResults.aggregate_array(
    'JRC_RP100_Max_Depth_m'
  )
);

print(
  'ASSESSMENT STATUSES:',
  correctedResults.aggregate_array(
    'JRC_Assessment_Status'
  )
);

print('Corrected flood-buffer extraction completed.');

// ==========================================
// FINAL JRC FLOOD RESULT INSPECTION
// ==========================================

print(
  'FIRST PROPERTY RECORD:',
  correctedResults.first().toDictionary()
);

print(
  'PROPERTY IDS:',
  correctedResults.aggregate_array('Property_ID')
);

print(
  'BUFFER DISTANCES:',
  correctedResults.aggregate_array('Buffer_Distance_m')
);

print(
  'VALID PIXEL COUNTS:',
  correctedResults.aggregate_array(
    'JRC_Valid_Flood_Pixel_Count'
  )
);

print(
  'DEPTH PIXEL COUNTS:',
  correctedResults.aggregate_array(
    'JRC_Depth_Pixel_Count'
  )
);

print(
  'MAXIMUM FLOOD DEPTHS:',
  correctedResults.aggregate_array(
    'JRC_RP100_Max_Depth_m'
  )
);

print(
  'ASSESSMENT STATUSES:',
  correctedResults.aggregate_array(
    'JRC_Assessment_Status'
  )
);

// ===============================================
// RWA JRC FLOOD EVIDENCE: CSV EXPORT
// ===============================================

// 1. Select the required evidence fields

var floodEvidenceExport = correctedResults.select([
  'Property_ID',
  'Location',
  'Buffer_Distance_m',
  'JRC_Valid_Flood_Pixel_Count',
  'JRC_Depth_Pixel_Count',
  'JRC_RP100_Mean_Depth_m',
  'JRC_RP100_Max_Depth_m',
  'JRC_Assessment_Status'
]);

// 2. Inspect mean depth values

print(
  'JRC 100-YEAR MEAN FLOOD DEPTHS:',
  correctedResults.aggregate_array(
    'JRC_RP100_Mean_Depth_m'
  )
);

// 3. Preview export records

print(
  'FLOOD EVIDENCE EXPORT PREVIEW:',
  floodEvidenceExport.limit(5)
);

// 4. Export CSV to Google Drive

Export.table.toDrive({
  collection: floodEvidenceExport,

  description: 'RWA_JRC_RP100_Flood_Evidence',

  fileNamePrefix: 'rwa_jrc_rp100_flood_buffer_evidence',

  fileFormat: 'CSV',

  selectors: [
    'Property_ID',
    'Location',
    'Buffer_Distance_m',
    'JRC_Valid_Flood_Pixel_Count',
    'JRC_Depth_Pixel_Count',
    'JRC_RP100_Mean_Depth_m',
    'JRC_RP100_Max_Depth_m',
    'JRC_Assessment_Status'
  ]
});

print('JRC flood evidence export task created.');

// ======================================================
// RWA: VERIFY ACTUAL JRC FLOOD PIXEL VALUES
// ======================================================

// Inspect three areas where flood pixels were detected.

var floodInspectionAreas = [
  {
    property: 'PROP-005',
    distance: 500
  },
  {
    property: 'PROP-002',
    distance: 3000
  },
  {
    property: 'PROP-005',
    distance: 5000
  }
];

// All seven depth bands and the auxiliary bands.

var bandsToInspect = [
  'RP10_depth',
  'RP20_depth',
  'RP50_depth',
  'RP75_depth',
  'RP100_depth',
  'RP200_depth',
  'RP500_depth',
  'RP100_depth_category',
  'permanent_water_class',
  'spurious_depth_category'
];

// Inspect the frequency distribution of actual pixel values.

floodInspectionAreas.forEach(function(item) {

  var property = ee.Feature(
    properties.filter(
      ee.Filter.eq('Property_ID', item.property)
    ).first()
  );

  var area = property.geometry().buffer(
    item.distance
  );

  var pixelHistograms = firstImage
    .select(bandsToInspect)
    .reduceRegion({
      reducer: ee.Reducer.frequencyHistogram(),
      geometry: area,
      scale: 90,
      maxPixels: 1e8,
      tileScale: 4
    });

  print(
    item.property + ' - ' +
    item.distance + 'm PIXEL VALUE DISTRIBUTION:',
    pixelHistograms
  );

});

print('JRC pixel-level verification completed.');

// ======================================================
// RWA: WRI AQUEDUCT COASTAL FLOOD DATA DISCOVERY
// ======================================================

// 1. Load WRI Aqueduct Flood Hazard Maps Version 2

var aqueduct = ee.ImageCollection(
  'WRI/Aqueduct_Flood_Hazard_Maps/V2'
);

// 2. Identify coastal flood images

var coastalImages = aqueduct
  .filter(
    ee.Filter.eq('floodtype', 'inuncoast')
  )
  .filterBounds(searchArea);

// 3. Identify historical baseline coastal images

var historicalCoastal = coastalImages.filter(
  ee.Filter.eq('climatescenario', 'historical')
);

// 4. Print dataset counts

print('WRI AQUEDUCT COASTAL FLOOD DATA AUDIT');

print(
  'Total Aqueduct images:',
  aqueduct.size()
);

print(
  'Coastal flood images:',
  coastalImages.size()
);

print(
  'Historical coastal flood images:',
  historicalCoastal.size()
);

// 5. Inspect coastal flood return periods

print(
  'Available coastal return periods:',
  coastalImages.aggregate_array('returnperiod')
    .distinct()
    .sort()
);

// 6. Inspect climate scenarios

print(
  'Available coastal climate scenarios:',
  coastalImages.aggregate_array('climatescenario')
    .distinct()
);

// 7. Inspect sea-level projection options

print(
  'Available coastal projections:',
  coastalImages.aggregate_array('projection')
    .distinct()
);

// 8. Inspect subsidence options

print(
  'Available coastal subsidence settings:',
  coastalImages.aggregate_array('subsidence')
    .distinct()
);

// 9. Inspect the first historical coastal image

print(
  'FIRST HISTORICAL COASTAL IMAGE:',
  historicalCoastal.first()
);

// 10. Inspect its complete metadata

print(
  'HISTORICAL COASTAL IMAGE METADATA:',
  ee.Image(historicalCoastal.first())
    .toDictionary()
);

// 11. Display the sample properties

Map.centerObject(searchArea, 8);

Map.addLayer(
  properties,
  {color: 'red'},
  'RWA Sample Properties'
);

print('WRI coastal dataset inspection completed.');

// ======================================================
// RWA: WRI HISTORICAL 100-YEAR COASTAL SCENARIO
// ======================================================

// 1. Filter coastal flood data
var historicalRP100 = coastalImages
  .filter(
    ee.Filter.eq('climatescenario', 'historical')
  )
  .filter(
    ee.Filter.eq('returnperiod', 100)
  );

// 2. Count available images
print(
  'HISTORICAL 100-YEAR COASTAL IMAGE COUNT:',
  historicalRP100.size()
);

// 3. Check subsidence settings
print(
  'SUBSIDENCE OPTIONS:',
  historicalRP100.aggregate_histogram('subsidence')
);

// 4. Check sea-level projection settings
print(
  'SEA-LEVEL PROJECTION OPTIONS:',
  historicalRP100.aggregate_histogram('projection')
);

// 5. Inspect the available images
print(
  'HISTORICAL 100-YEAR IMAGE COLLECTION:',
  historicalRP100
);

// 6. Inspect the first matching image
var exampleCoastal = ee.Image(
  historicalRP100.first()
);

print(
  'FIRST MATCHING IMAGE METADATA:',
  exampleCoastal.toDictionary()
);

// 7. Confirm available data band
print(
  'COASTAL FLOOD BANDS:',
  exampleCoastal.bandNames()
);

// 8. Check the number of records for each subsidence option
print(
  'WITHOUT SUBSIDENCE:',
  historicalRP100.filter(
    ee.Filter.eq('subsidence', 'nosub')
  ).size()
);

print(
  'WITH SUBSIDENCE:',
  historicalRP100.filter(
    ee.Filter.eq('subsidence', 'wtsub')
  ).size()
);

print('Historical coastal scenario inspection completed.');

// ======================================================
// RWA: INSPECT ALL FIVE HISTORICAL COASTAL IMAGES
// ======================================================

// 1. Display the image IDs

print(
  'HISTORICAL RP100 IMAGE IDS:',
  historicalRP100.aggregate_array('system:index')
);

// 2. Display individual metadata properties

print(
  'FLOOD TYPES:',
  historicalRP100.aggregate_array('floodtype')
);

print(
  'CLIMATE SCENARIOS:',
  historicalRP100.aggregate_array('climatescenario')
);

print(
  'RETURN PERIODS:',
  historicalRP100.aggregate_array('returnperiod')
);

print(
  'SUBSIDENCE SETTINGS:',
  historicalRP100.aggregate_array('subsidence')
);

print(
  'PROJECTION VALUES:',
  historicalRP100.aggregate_array('projection')
);

// 3. Create a readable metadata table

var coastalMetadata = ee.FeatureCollection(
  historicalRP100.map(function(image) {

    return ee.Feature(null, {

      Image_ID: image.get('system:index'),

      Flood_Type: image.get('floodtype'),

      Climate_Scenario: image.get('climatescenario'),

      Return_Period: image.get('returnperiod'),

      Subsidence: image.get('subsidence'),

      Projection: image.get('projection')

    });

  })
);

// 4. Display all five records

print(
  'COMPLETE HISTORICAL COASTAL METADATA TABLE:',
  coastalMetadata
);

// 5. Separate baseline without subsidence

var coastalBaselineNoSub = historicalRP100
  .filter(ee.Filter.eq('subsidence', 'nosub'));

print(
  'HISTORICAL BASELINE WITHOUT SUBSIDENCE:',
  coastalBaselineNoSub
);

print(
  'BASELINE IMAGE COUNT:',
  coastalBaselineNoSub.size()
);

// 6. Inspect the baseline image

var baselineImage = ee.Image(
  coastalBaselineNoSub.first()
);

print(
  'BASELINE IMAGE BAND:',
  baselineImage.bandNames()
);

print(
  'BASELINE IMAGE METADATA:',
  baselineImage.toDictionary()
);

print('Historical coastal metadata inspection completed.');

// ======================================================
// RWA: WRI HISTORICAL COASTAL FLOOD EXTRACTION
// Historical | RP100 | No Subsidence | Projection 95
// ======================================================

// 1. Select the historical 100-year baseline

var wriBaselineCollection = historicalRP100
  .filter(ee.Filter.eq('subsidence', 'nosub'))
  .filter(ee.Filter.eq('projection', 95));

print(
  'SELECTED BASELINE IMAGE COUNT:',
  wriBaselineCollection.size()
);

// 2. Load the selected image

var wriBaseline = ee.Image(
  wriBaselineCollection.first()
);

var wriDepth = wriBaseline.select(
  'inundation_depth'
);

print(
  'SELECTED IMAGE ID:',
  wriBaseline.get('system:index')
);

print(
  'SELECTED IMAGE CONFIGURATION:',
  wriBaseline.toDictionary()
);

// 3. Display coastal flood-depth map

Map.addLayer(
  wriDepth.clip(searchArea),
  {
    min: 0,
    max: 5,
    palette: [
      'ffffff',
      'ffffcc',
      'a1dab4',
      '41b6c4',
      '225ea8'
    ]
  },
  'WRI Historical RP100 Coastal Flood - No Subsidence'
);

// 4. Extract flood depth at the sample coordinates

var coastalBufferDistances = [
  1000,
  3000,
  5000
];

var coastalResults = ee.FeatureCollection([]);

coastalBufferDistances.forEach(function(distance) {

  var bufferRecords = properties.map(function(property) {

    var propertyPoint = property.geometry();

    var buffer = propertyPoint.buffer(distance);

    // ------------------------------------------
    // A. POINT DEPTH
    // ------------------------------------------

    var pointDictionary = ee.Dictionary(
      wriDepth.reduceRegion({
        reducer: ee.Reducer.first(),
        geometry: propertyPoint,
        scale: 1000,
        maxPixels: 1e6
      })
    );

    var pointAvailable = pointDictionary.contains(
      'inundation_depth'
    );

    var pointDepth = ee.Number(
      ee.Algorithms.If(
        pointAvailable,
        pointDictionary.get('inundation_depth'),
        -9999
      )
    );

    // ------------------------------------------
    // B. BUFFER DEPTH STATISTICS
    // ------------------------------------------

    var depthStatistics = ee.Dictionary(
      wriDepth.reduceRegion({

        reducer: ee.Reducer.mean()
          .combine({
            reducer2: ee.Reducer.max(),
            sharedInputs: true
          })
          .combine({
            reducer2: ee.Reducer.count(),
            sharedInputs: true
          }),

        geometry: buffer,

        scale: 1000,

        maxPixels: 1e8,

        tileScale: 4

      })
    );

    var validSupport = ee.Number(
      ee.Algorithms.If(
        depthStatistics.contains(
          'inundation_depth_count'
        ),
        depthStatistics.get(
          'inundation_depth_count'
        ),
        0
      )
    );

    var meanDepth = ee.Number(
      ee.Algorithms.If(
        validSupport.gt(0),
        depthStatistics.get(
          'inundation_depth_mean'
        ),
        -9999
      )
    );

    var maximumDepth = ee.Number(
      ee.Algorithms.If(
        validSupport.gt(0),
        depthStatistics.get(
          'inundation_depth_max'
        ),
        -9999
      )
    );

    // ------------------------------------------
    // C. POSITIVE DEPTH PIXEL SUPPORT
    // ------------------------------------------

    var positiveDepthImage = wriDepth
      .updateMask(wriDepth.gt(0))
      .rename('positive_depth');

    var positiveDictionary = ee.Dictionary(
      positiveDepthImage.reduceRegion({

        reducer: ee.Reducer.count(),

        geometry: buffer,

        scale: 1000,

        maxPixels: 1e8,

        tileScale: 4

      })
    );

    var positiveSupport = ee.Number(
      ee.Algorithms.If(
        positiveDictionary.contains('positive_depth'),
        positiveDictionary.get('positive_depth'),
        0
      )
    );

    // ------------------------------------------
    // D. ASSESSMENT STATUS
    // ------------------------------------------

    var assessmentStatus = ee.Algorithms.If(

      validSupport.eq(0),

      'NO VALID WRI DATA IN BUFFER',

      ee.Algorithms.If(

        maximumDepth.gt(0),

        'POSITIVE MODELLED COASTAL DEPTH IN BUFFER',

        'VALID MODEL COVERAGE; NO POSITIVE DEPTH'

      )

    );

    // ------------------------------------------
    // E. BUILD THE EVIDENCE RECORD
    // ------------------------------------------

    return ee.Feature(null, {

      Property_ID: property.get('Property_ID'),

      Location: property.get('Location'),

      WRI_Flood_Type: 'Coastal',

      WRI_Climate_Scenario: 'historical',

      WRI_Return_Period: 100,

      WRI_Subsidence: 'nosub',

      WRI_Projection_Percentile: 95,

      WRI_Buffer_Distance_m: distance,

      WRI_Point_Depth_m: pointDepth,

      WRI_Point_Data_Status: ee.Algorithms.If(
        pointAvailable,
        'POINT DATA AVAILABLE',
        'NO POINT DATA'
      ),

      WRI_Valid_Pixel_Support: validSupport,

      WRI_Positive_Depth_Pixel_Support: positiveSupport,

      WRI_Mean_Depth_m: meanDepth,

      WRI_Max_Depth_m: maximumDepth,

      WRI_Assessment_Status: assessmentStatus,

      WRI_Resolution_m: 1000

    });

  });

  coastalResults = coastalResults.merge(
    bufferRecords
  );

});

// 5. Display results

print(
  'WRI COASTAL FLOOD EVIDENCE:',
  coastalResults
);

print(
  'TOTAL COASTAL RECORDS:',
  coastalResults.size()
);

print(
  'PROPERTY IDS:',
  coastalResults.aggregate_array('Property_ID')
);

print(
  'BUFFER DISTANCES:',
  coastalResults.aggregate_array(
    'WRI_Buffer_Distance_m'
  )
);

print(
  'POINT FLOOD DEPTHS:',
  coastalResults.aggregate_array(
    'WRI_Point_Depth_m'
  )
);

print(
  'MAXIMUM COASTAL DEPTHS:',
  coastalResults.aggregate_array(
    'WRI_Max_Depth_m'
  )
);

print(
  'COASTAL ASSESSMENT STATUSES:',
  coastalResults.aggregate_array(
    'WRI_Assessment_Status'
  )
);

print('WRI coastal extraction completed.');
// ============================================
// WRI COASTAL DATA: FINAL COVERAGE CHECK
// ============================================

print(
  'VALID WRI PIXEL COUNTS:',
  coastalResults.aggregate_array(
    'WRI_Valid_Pixel_Support'
  )
);

print(
  'POSITIVE FLOOD PIXEL COUNTS:',
  coastalResults.aggregate_array(
    'WRI_Positive_Depth_Pixel_Support'
  )
);

print(
  'POINT DATA AVAILABILITY:',
  coastalResults.aggregate_array(
    'WRI_Point_Data_Status'
  )
);

print(
  'BUFFER ASSESSMENT STATUS:',
  coastalResults.aggregate_array(
    'WRI_Assessment_Status'
  )
);

print(
  'MEAN COASTAL FLOOD DEPTHS:',
  coastalResults.aggregate_array(
    'WRI_Mean_Depth_m'
  )
);

print(
  'MAXIMUM COASTAL FLOOD DEPTHS:',
  coastalResults.aggregate_array(
    'WRI_Max_Depth_m'
  )
);

// ======================================================
// RWA: EXPORT WRI COASTAL FLOOD EVIDENCE
// ======================================================

// 1. Prepare the coastal evidence fields

var coastalEvidenceExport = coastalResults.select([

  'Property_ID',
  'Location',

  'WRI_Flood_Type',
  'WRI_Climate_Scenario',
  'WRI_Return_Period',
  'WRI_Subsidence',
  'WRI_Projection_Percentile',

  'WRI_Buffer_Distance_m',

  'WRI_Point_Depth_m',
  'WRI_Point_Data_Status',

  'WRI_Valid_Pixel_Support',
  'WRI_Positive_Depth_Pixel_Support',

  'WRI_Mean_Depth_m',
  'WRI_Max_Depth_m',

  'WRI_Assessment_Status',
  'WRI_Resolution_m'

]);

// 2. Verify record count

print(
  'COASTAL EXPORT RECORD COUNT:',
  coastalEvidenceExport.size()
);

// 3. Inspect the exported fields

print(
  'COASTAL EXPORT PROPERTY IDS:',
  coastalEvidenceExport.aggregate_array('Property_ID')
);

print(
  'COASTAL EXPORT DEPTH VALUES:',
  coastalEvidenceExport.aggregate_array('WRI_Max_Depth_m')
);

// 4. Create Google Drive export

Export.table.toDrive({

  collection: coastalEvidenceExport,

  description: 'RWA_WRI_Historical_RP100_Coastal_Evidence',

  fileNamePrefix: 'rwa_wri_coastal_flood_evidence',

  fileFormat: 'CSV',

  selectors: [
    'Property_ID',
    'Location',
    'WRI_Flood_Type',
    'WRI_Climate_Scenario',
    'WRI_Return_Period',
    'WRI_Subsidence',
    'WRI_Projection_Percentile',
    'WRI_Buffer_Distance_m',
    'WRI_Point_Depth_m',
    'WRI_Point_Data_Status',
    'WRI_Valid_Pixel_Support',
    'WRI_Positive_Depth_Pixel_Support',
    'WRI_Mean_Depth_m',
    'WRI_Max_Depth_m',
    'WRI_Assessment_Status',
    'WRI_Resolution_m'
  ]

});

print('WRI coastal evidence export task created.');

// ======================================================
// RWA: FUTURE COASTAL FLOOD SCENARIO DISCOVERY
// ======================================================

// 1. Select future coastal flood images

var futureCoastalRP100 = aqueduct
  .filterBounds(searchArea)
  .filter(ee.Filter.eq('floodtype', 'inuncoast'))
  .filter(ee.Filter.eq('returnperiod', 100))
  .filter(
    ee.Filter.inList(
      'climatescenario',
      ['rcp4p5', 'rcp8p5']
    )
  );

// 2. Count the available future images

print(
  'TOTAL FUTURE COASTAL RP100 IMAGES:',
  futureCoastalRP100.size()
);

// 3. Inspect available climate pathways

print(
  'FUTURE CLIMATE SCENARIOS:',
  futureCoastalRP100.aggregate_histogram(
    'climatescenario'
  )
);

// 4. Inspect future years

print(
  'AVAILABLE FUTURE YEARS:',
  futureCoastalRP100.aggregate_histogram(
    'year'
  )
);

// 5. Inspect sea-level projection percentiles

print(
  'FUTURE SEA-LEVEL PROJECTIONS:',
  futureCoastalRP100.aggregate_histogram(
    'projection'
  )
);

// 6. Inspect subsidence options

print(
  'FUTURE SUBSIDENCE SETTINGS:',
  futureCoastalRP100.aggregate_histogram(
    'subsidence'
  )
);

// 7. Create a detailed metadata table

var futureMetadata = ee.FeatureCollection(
  futureCoastalRP100.map(function(image) {

    image = ee.Image(image);

    return ee.Feature(null, {

      Image_ID: image.get('system:index'),

      Climate_Scenario:
        image.get('climatescenario'),

      Year: image.get('year'),

      Return_Period:
        image.get('returnperiod'),

      Subsidence:
        image.get('subsidence'),

      Projection_Percentile:
        image.get('projection')

    });

  })
);

// 8. Display the metadata table

print(
  'FUTURE COASTAL SCENARIO METADATA:',
  futureMetadata
);

// 9. Confirm that the baseline remains available

print(
  'HISTORICAL BASELINE IMAGE:',
  baselineImage
);

print('Future coastal scenario discovery completed.');

 // ================================================
 // RWA FUTURE COASTAL SCENARIO AUDIT
 // ================================================

var aqueduct = ee.ImageCollection(
  'WRI/Aqueduct_Flood_Hazard_Maps/V2'
);

// Select coastal, 100-year future scenarios

var futureImages = aqueduct
  .filter(ee.Filter.eq('floodtype', 'inuncoast'))
  .filter(ee.Filter.eq('returnperiod', 100))
  .filter(
    ee.Filter.inList(
      'climatescenario',
      ['rcp4p5', 'rcp8p5']
    )
  );

// Define all expected combinations

var climates = ['rcp4p5', 'rcp8p5'];

var years = [2030, 2050, 2080];

var projections = [5, 50, 95];

var subsidenceOptions = ['nosub', 'wtsub'];

// Build a complete scenario audit

var auditRows = [];

climates.forEach(function(climate) {

  years.forEach(function(year) {

    projections.forEach(function(projection) {

      subsidenceOptions.forEach(function(subsidence) {

        var matchingImages = futureImages
          .filter(ee.Filter.eq('climatescenario', climate))
          .filter(ee.Filter.eq('year', year))
          .filter(ee.Filter.eq('projection', projection))
          .filter(ee.Filter.eq('subsidence', subsidence));

        auditRows.push(
          ee.Feature(null, {

            Climate_Scenario: climate,

            Year: year,

            Projection_Percentile: projection,

            Subsidence: subsidence,

            Image_Count: matchingImages.size(),

            Image_ID: matchingImages.aggregate_first(
              'system:index'
            )

          })
        );

      });

    });

  });

});

var scenarioAudit = ee.FeatureCollection(auditRows);

// Print verification results

print(
  'EXPECTED SCENARIO COMBINATIONS:',
  36
);

print(
  'AUDITED SCENARIO COMBINATIONS:',
  scenarioAudit.size()
);

print(
  'IMAGE COUNTS FOR EACH COMBINATION:',
  scenarioAudit.aggregate_array('Image_Count')
);

print(
  'MISSING SCENARIO COMBINATIONS:',
  scenarioAudit.filter(
    ee.Filter.eq('Image_Count', 0)
  ).size()
);

print(
  'DUPLICATE SCENARIO COMBINATIONS:',
  scenarioAudit.filter(
    ee.Filter.gt('Image_Count', 1)
  ).size()
);

print(
  'FIRST SCENARIO RECORD:',
  scenarioAudit.first().toDictionary()
);

print('Future coastal scenario audit completed.');

