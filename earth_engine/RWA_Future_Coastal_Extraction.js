
// ========================================================
// RWA FUTURE COASTAL FLOOD EVIDENCE EXTRACTION
// WRI AQUEDUCT V2
// RP100 | MEDIAN PROJECTION (50th PERCENTILE)
// ========================================================

// 1. FIVE ILLUSTRATIVE SAMPLE PROPERTIES

var properties = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Point([-0.168, 5.606]),
    {Property_ID: 'PROP-001', Location: 'Airport Residential, Accra'}),
  ee.Feature(ee.Geometry.Point([-1.282, 5.114]),
    {Property_ID: 'PROP-002', Location: 'Cape Coast Near UCC'}),
  ee.Feature(ee.Geometry.Point([-1.602, 6.674]),
    {Property_ID: 'PROP-003', Location: 'Kumasi Asokwa'}),
  ee.Feature(ee.Geometry.Point([-0.151, 5.632]),
    {Property_ID: 'PROP-004', Location: 'East Legon, Accra'}),
  ee.Feature(ee.Geometry.Point([-1.348, 5.085]),
    {Property_ID: 'PROP-005', Location: 'Elmina Coastline'})
]);

// 2. LOAD WRI AQUEDUCT V2

var aqueduct = ee.ImageCollection(
  'WRI/Aqueduct_Flood_Hazard_Maps/V2'
);

// 3. FILTER FUTURE COASTAL FLOOD DATA

var futureImages = aqueduct
  .filter(ee.Filter.eq('floodtype', 'inuncoast'))
  .filter(ee.Filter.eq('returnperiod', 100))
  .filter(ee.Filter.inList(
    'climatescenario',
    ['rcp4p5', 'rcp8p5']
  ))
  .filter(ee.Filter.eq('projection', 50));

// 4. DEFINE SCENARIOS

var climates = ['rcp4p5', 'rcp8p5'];
var years = [2030, 2050, 2080];
var subsidenceOptions = ['nosub', 'wtsub'];
var bufferDistances = [1000, 3000, 5000];

// 5. INITIALISE THE RESULTS

var futureEvidence = ee.FeatureCollection([]);

// 6. PROCESS ALL SCENARIO COMBINATIONS

climates.forEach(function(climate) {

  years.forEach(function(year) {

    subsidenceOptions.forEach(function(subsidence) {

      var matchingImages = futureImages
        .filter(ee.Filter.eq('climatescenario', climate))
        .filter(ee.Filter.eq('year', year))
        .filter(ee.Filter.eq('subsidence', subsidence));

      var imageCount = matchingImages.size();

      print(
        climate + ' | ' + year + ' | ' + subsidence +
        ' | Matching images:',
        imageCount
      );

      // One matching image was confirmed in the previous audit.
      var image = ee.Image(
        matchingImages.first()
      ).select('inundation_depth');

      var imageId = image.get('system:index');

      // 7. ANALYSE ALL THREE BUFFER DISTANCES

      bufferDistances.forEach(function(distance) {

        var propertyRecords = properties.map(function(property) {

          var point = property.geometry();
          var buffer = point.buffer(distance);

          // A. Point depth

          var pointStats = ee.Dictionary(
            image.reduceRegion({
              reducer: ee.Reducer.first(),
              geometry: point,
              scale: 1000,
              maxPixels: 1e6
            })
          );

          var pointAvailable = pointStats.contains(
            'inundation_depth'
          );

          var pointDepth = ee.Algorithms.If(
            pointAvailable,
            pointStats.get('inundation_depth'),
            -9999
          );

          // B. Buffer depth statistics

          var depthStats = ee.Dictionary(
            image.reduceRegion({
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

          var validCount = ee.Number(
            ee.Algorithms.If(
              depthStats.contains('inundation_depth_count'),
              depthStats.get('inundation_depth_count'),
              0
            )
          );

          var meanDepth = ee.Algorithms.If(
            validCount.gt(0),
            depthStats.get('inundation_depth_mean'),
            -9999
          );

          var maxDepth = ee.Algorithms.If(
            validCount.gt(0),
            depthStats.get('inundation_depth_max'),
            -9999
          );

          // C. Count positive-depth pixels

          var positiveImage = image
            .updateMask(image.gt(0))
            .rename('positive_depth');

          var positiveStats = ee.Dictionary(
            positiveImage.reduceRegion({
              reducer: ee.Reducer.count(),
              geometry: buffer,
              scale: 1000,
              maxPixels: 1e8,
              tileScale: 4
            })
          );

          var positiveCount = ee.Number(
            ee.Algorithms.If(
              positiveStats.contains('positive_depth'),
              positiveStats.get('positive_depth'),
              0
            )
          );

          // D. Classify data availability

          var status = ee.Algorithms.If(
            validCount.eq(0),
            'NO VALID WRI DATA IN BUFFER',
            ee.Algorithms.If(
              positiveCount.gt(0),
              'POSITIVE MODELLED COASTAL DEPTH DETECTED',
              'VALID COVERAGE - NO POSITIVE DEPTH DETECTED'
            )
          );

          // E. Create the evidence record

          return ee.Feature(null, {
            Property_ID: property.get('Property_ID'),
            Location: property.get('Location'),
            WRI_Image_ID: imageId,
            WRI_Image_Count: imageCount,

            WRI_Flood_Type: 'Coastal',
            WRI_Climate_Scenario: climate,
            WRI_Year: year,
            WRI_Return_Period: 100,
            WRI_Projection_Percentile: 50,
            WRI_Subsidence: subsidence,

            WRI_Buffer_Distance_m: distance,

            WRI_Point_Depth_m: pointDepth,

            WRI_Point_Data_Status: ee.Algorithms.If(
              pointAvailable,
              'POINT DATA AVAILABLE',
              'NO POINT DATA'
            ),

            WRI_Valid_Pixel_Support: validCount,
            WRI_Positive_Depth_Pixel_Support: positiveCount,

            WRI_Mean_Depth_m: meanDepth,
            WRI_Max_Depth_m: maxDepth,

            WRI_Assessment_Status: status,
            WRI_Resolution_m: 1000
          });
        });

        futureEvidence = futureEvidence.merge(
          propertyRecords
        );

      });

    });

  });

});

// 8. VALIDATE THE RESULTS

print('EXPECTED FUTURE RECORDS:', 180);

print('ACTUAL FUTURE RECORDS:', futureEvidence.size());

print(
  'UNIQUE PROPERTIES:',
  futureEvidence.aggregate_array('Property_ID').distinct()
);

print(
  'CLIMATE SCENARIO COUNTS:',
  futureEvidence.aggregate_histogram('WRI_Climate_Scenario')
);

print(
  'FUTURE YEAR COUNTS:',
  futureEvidence.aggregate_histogram('WRI_Year')
);

print(
  'SUBSIDENCE COUNTS:',
  futureEvidence.aggregate_histogram('WRI_Subsidence')
);

print(
  'BUFFER DISTANCE COUNTS:',
  futureEvidence.aggregate_histogram('WRI_Buffer_Distance_m')
);

print(
  'ASSESSMENT STATUS SUMMARY:',
  futureEvidence.aggregate_histogram('WRI_Assessment_Status')
);

print(
  'FUTURE EVIDENCE PREVIEW:',
  futureEvidence.limit(10)
);

// 9. EXPORT THE FUTURE EVIDENCE

Export.table.toDrive({
  collection: futureEvidence,
  description: 'RWA_WRI_Future_RP100_Median_Projection_Evidence',
  fileNamePrefix: 'rwa_wri_future_coastal_flood_evidence',
  fileFormat: 'CSV'
});

print('Future coastal flood export task created.');

// ========================================================
// RWA: LOW AND HIGH SEA-LEVEL SENSITIVITY ANALYSIS
// WRI AQUEDUCT | RP100 | PROJECTIONS 5 AND 95
// ========================================================

// 1. Load future coastal scenarios

var sensitivityImages = ee.ImageCollection(
  'WRI/Aqueduct_Flood_Hazard_Maps/V2'
)
.filter(ee.Filter.eq('floodtype', 'inuncoast'))
.filter(ee.Filter.eq('returnperiod', 100))
.filter(ee.Filter.inList(
  'climatescenario',
  ['rcp4p5', 'rcp8p5']
))
.filter(ee.Filter.inList('projection', [5, 95]));

// 2. Define scenario combinations

var sensitivityClimates = ['rcp4p5', 'rcp8p5'];

var sensitivityYears = [2030, 2050, 2080];

var sensitivityProjections = [5, 95];

var sensitivitySubsidence = ['nosub', 'wtsub'];

var sensitivityBuffers = [1000, 3000, 5000];

// 3. Initialise results

var sensitivityEvidence = ee.FeatureCollection([]);

// 4. Process the 24 scenario combinations

sensitivityClimates.forEach(function(climate) {

  sensitivityYears.forEach(function(year) {

    sensitivityProjections.forEach(function(projection) {

      sensitivitySubsidence.forEach(function(subsidence) {

        var matchingImages = sensitivityImages
          .filter(ee.Filter.eq(
            'climatescenario', climate
          ))
          .filter(ee.Filter.eq('year', year))
          .filter(ee.Filter.eq(
            'projection', projection
          ))
          .filter(ee.Filter.eq(
            'subsidence', subsidence
          ));

        var imageCount = matchingImages.size();

        print(
          climate + ' | ' + year + ' | ' +
          projection + ' | ' + subsidence,
          imageCount
        );

        var image = ee.Image(
          matchingImages.first()
        ).select('inundation_depth');

        var imageId = image.get('system:index');

        // 5. Assess three buffer distances

        sensitivityBuffers.forEach(function(distance) {

          var propertyRecords = properties.map(function(property) {

            var point = property.geometry();

            var buffer = point.buffer(distance);

            // Point-level depth

            var pointStats = ee.Dictionary(
              image.reduceRegion({
                reducer: ee.Reducer.first(),
                geometry: point,
                scale: 1000,
                maxPixels: 1e6
              })
            );

            var pointAvailable = pointStats.contains(
              'inundation_depth'
            );

            var pointDepth = ee.Algorithms.If(
              pointAvailable,
              pointStats.get('inundation_depth'),
              -9999
            );

            // Buffer-level statistics

            var depthStats = ee.Dictionary(
              image.reduceRegion({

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

            var validCount = ee.Number(
              ee.Algorithms.If(
                depthStats.contains('inundation_depth_count'),
                depthStats.get('inundation_depth_count'),
                0
              )
            );

            var meanDepth = ee.Algorithms.If(
              validCount.gt(0),
              depthStats.get('inundation_depth_mean'),
              -9999
            );

            var maxDepth = ee.Algorithms.If(
              validCount.gt(0),
              depthStats.get('inundation_depth_max'),
              -9999
            );

            // Count positive flood-depth pixels

            var positiveImage = image
              .updateMask(image.gt(0))
              .rename('positive_depth');

            var positiveStats = ee.Dictionary(
              positiveImage.reduceRegion({

                reducer: ee.Reducer.count(),

                geometry: buffer,

                scale: 1000,

                maxPixels: 1e8,

                tileScale: 4

              })
            );

            var positiveCount = ee.Number(
              ee.Algorithms.If(
                positiveStats.contains('positive_depth'),
                positiveStats.get('positive_depth'),
                0
              )
            );

            // Assessment status

            var status = ee.Algorithms.If(

              validCount.eq(0),

              'NO VALID WRI DATA IN BUFFER',

              ee.Algorithms.If(
                positiveCount.gt(0),

                'POSITIVE MODELLED COASTAL DEPTH DETECTED',

                'VALID COVERAGE - NO POSITIVE DEPTH DETECTED'
              )
            );

            // Create feature

            return ee.Feature(null, {

              Property_ID: property.get('Property_ID'),

              Location: property.get('Location'),

              WRI_Image_ID: imageId,

              WRI_Image_Count: imageCount,

              WRI_Flood_Type: 'Coastal',

              WRI_Climate_Scenario: climate,

              WRI_Year: year,

              WRI_Return_Period: 100,

              WRI_Projection_Percentile: projection,

              WRI_Subsidence: subsidence,

              WRI_Buffer_Distance_m: distance,

              WRI_Point_Depth_m: pointDepth,

              WRI_Point_Data_Status: ee.Algorithms.If(
                pointAvailable,
                'POINT DATA AVAILABLE',
                'NO POINT DATA'
              ),

              WRI_Valid_Pixel_Support: validCount,

              WRI_Positive_Depth_Pixel_Support: positiveCount,

              WRI_Mean_Depth_m: meanDepth,

              WRI_Max_Depth_m: maxDepth,

              WRI_Assessment_Status: status,

              WRI_Resolution_m: 1000

            });

          });

          sensitivityEvidence = sensitivityEvidence.merge(
            propertyRecords
          );

        });

      });

    });

  });

});

// 6. Validate the sensitivity analysis

print('EXPECTED RECORDS:', 360);

print('ACTUAL RECORDS:', sensitivityEvidence.size());

print(
  'PROJECTION COUNTS:',
  sensitivityEvidence.aggregate_histogram(
    'WRI_Projection_Percentile'
  )
);

print(
  'CLIMATE COUNTS:',
  sensitivityEvidence.aggregate_histogram(
    'WRI_Climate_Scenario'
  )
);

print(
  'YEAR COUNTS:',
  sensitivityEvidence.aggregate_histogram('WRI_Year')
);

print(
  'SUBSIDENCE COUNTS:',
  sensitivityEvidence.aggregate_histogram('WRI_Subsidence')
);

print(
  'ASSESSMENT STATUS SUMMARY:',
  sensitivityEvidence.aggregate_histogram(
    'WRI_Assessment_Status'
  )
);

print(
  'SENSITIVITY RESULTS PREVIEW:',
  sensitivityEvidence.limit(10)
);

// 7. Export the sensitivity evidence

Export.table.toDrive({

  collection: sensitivityEvidence,

  description: 'RWA_WRI_Coastal_Low_High_Sensitivity',

  fileNamePrefix: 'rwa_wri_coastal_sensitivity_evidence',

  fileFormat: 'CSV'

});

print('Coastal sensitivity export task created.');
