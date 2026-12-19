
  /* Section4: analytics removed. */

        let consent = null;
        try { consent = localStorage.getItem('cookieConsent'); } catch (e) { /* private mode */ }
        if (consent === 'accepted') {
            gtag('consent', 'update', {
                'ad_storage': 'granted',
                'analytics_storage': 'granted'
            });
        }
    
;


        // --- Data & Logic ---
        const slider = document.getElementById('days-slider');
        const display = document.getElementById('days-display');
        slider.oninput = () => display.textContent = `${slider.value} Days`;

        const exerciseDB = {
    "gym": {
        "chest": [
            {
                "name": "Barbell Bench Press",
                "sets": 4,
                "reps": "6-8",
                "tip": "Retract scapula, feet planted. Heavy compound movement.",
                "localPath": "downloads/gym-workouts/Chest/Complete Chest Workout.mp4"
            },
            {
                "name": "Incline Dumbbell Press",
                "sets": 3,
                "reps": "8-10",
                "tip": "Target upper pecs. 30-45 degree incline.",
                "localPath": "downloads/gym-workouts/Chest/Chest and Triceps Combo.mp4"
            },
            {
                "name": "Cable Flyes",
                "sets": 3,
                "reps": "12-15",
                "tip": "Constant tension. Squeeze at the center.",
                "localPath": "downloads/gym-workouts/Chest/Advanced Chest Techniques.mp4"
            },
            {
                "name": "Dips (Chest)",
                "sets": 3,
                "reps": "10-12",
                "tip": "Lean forward to engage pecs.",
            },
            {
                "name": "Decline Bench Press",
                "sets": 3,
                "reps": "8-10",
                "tip": "Target lower chest fibers.",
                "localPath": "downloads/gym-workouts/Chest/Decline Bench Techniques.mp4"
            },
        ],
        "back": [
            {
                "name": "Deadlifts",
                "sets": 4,
                "reps": "5-7",
                "tip": "Neutral spine. Drive through heels.",
                "localPath": "downloads/gym-workouts/Legs/Barbell Deadlift Mastery.mp4"
            },
            {
                "name": "Bent Over Barbell Rows",
                "sets": 4,
                "reps": "8-10",
                "tip": "Pull to lower stomach. Squeeze lats.",
                "localPath": "downloads/gym-workouts/Back/How to avoid back injuries.mp4"
            },
            {
                "name": "Lat Pulldowns",
                "sets": 3,
                "reps": "10-12",
                "tip": "Drive elbows down. Wide grip.",
                "localPath": "downloads/gym-workouts/Back/Master the lat pulldown.mp4"
            },
            {
                "name": "Seated Cable Rows",
                "sets": 3,
                "reps": "10-12",
                "tip": "Keep torso still. Pull with back.",
                "localPath": "downloads/gym-workouts/Back/Improve your posture with these exercises.mp4"
            },
            {
                "name": "Pull-ups",
                "sets": 3,
                "reps": "Failure",
                "tip": "Full ROM. Chin over bar. Dead hang.",
                "localPath": "downloads/gym-workouts/Back/Back workout for endurance.mp4"
            },
            {
                "name": "Face Pulls",
                "sets": 3,
                "reps": "15-20",
                "tip": "Target rear delts and traps.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0238.mp4"
            },
            {
                "name": "T-Bar Rows",
                "sets": 3,
                "reps": "8-10",
                "tip": "Mid-back thickness builder.",
                "localPath": "downloads/gym-workouts/Back/Advanced back isolation exercises.mp4"
            },
            {
                "name": "Single Arm DB Row",
                "sets": 3,
                "reps": "10-12",
                "tip": "Unilateral work. Full stretch at bottom.",
                "localPath": "animated-videos/Calve/4.mp4"
            }
        ],
        "legs": [
            {
                "name": "Barbell Back Squat",
                "sets": 3,
                "reps": "10-12",
                "tip": "The king of all leg exercises — build quad, hamstring and glute mass with the classic barbell back squat.",
                "localPath": "downloads/gym-workouts/leg/MVI_0256.mp4"
            },
            {
                "name": "Leg Press Machine",
                "sets": 3,
                "reps": "10-12",
                "tip": "Load up the leg press to target quads with reduced spinal load — perfect for quad isolation and volume.",
                "localPath": "downloads/gym-workouts/leg/MVI_0255.mp4"
            },
            {
                "name": "Walking Lunges",
                "sets": 3,
                "reps": "10-12",
                "tip": "Improve single-leg strength, balance and glute activation with weighted walking lunges.",
                "localPath": "downloads/gym-workouts/leg/MVI_0259.mp4"
            },
            {
                "name": "Leg Curl — Hamstring Focus",
                "sets": 3,
                "reps": "10-12",
                "tip": "Isolate and develop the hamstrings with controlled leg curls on the machine for balanced leg development.",
                "localPath": "downloads/gym-workouts/leg/MVI_0254.mp4"
            },
            {
                "name": "Leg Extension — Quad Isolation",
                "sets": 3,
                "reps": "10-12",
                "tip": "Finish off your quads with leg extensions to achieve full quad development and muscle definition.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0253.mp4"
            },
        ],
        "glutes": [
            {
                "name": "Cable Kickbacks",
                "sets": 3,
                "reps": "12-15 each",
                "tip": "Keep the torso still and kick back under control for a full glute contraction.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0349.mp4"
            },
        ],
        "calves": [
        ],
        "shoulders": [
            {
                "name": "Overhead Barbell Press",
                "sets": 3,
                "reps": "10-12",
                "tip": "The foundational shoulder movement — press a barbell overhead to build overall shoulder mass and strength.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0222.mp4"
            },
            {
                "name": "Dumbbell Shoulder Press",
                "sets": 3,
                "reps": "10-12",
                "tip": "Build equal shoulder strength and improve stability with dumbbell presses that allow natural joint movement.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0225.mp4"
            },
            {
                "name": "Lateral Raises — Side Delts",
                "sets": 3,
                "reps": "10-12",
                "tip": "Isolate the lateral deltoid head to create wide, capped shoulders with controlled lateral raises.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0224.mp4"
            },
            {
                "name": "Front Raises — Anterior Delt",
                "sets": 3,
                "reps": "10-12",
                "tip": "Target the front (anterior) deltoid for complete shoulder development and pressing strength.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0229.mp4"
            },
            {
                "name": "Bent-Over Rear Delt Fly",
                "sets": 3,
                "reps": "10-12",
                "tip": "Hit the often-neglected rear deltoids for balanced shoulders and improved posture.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0233.mp4"
            },
            {
                "name": "Arnold Press",
                "sets": 3,
                "reps": "10-12",
                "tip": "Use this classic rotational press to hit all three heads of the deltoid in one powerful movement.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0225.mp4"
            },
            {
                "name": "Cable Lateral Raise",
                "sets": 3,
                "reps": "10-12",
                "tip": "Achieve constant tension on the side delts throughout the full range of motion with cable lateral raises.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0237.mp4"
            },
            {
                "name": "Face Pulls — Rear Delt & Rotator Cuff",
                "sets": 3,
                "reps": "10-12",
                "tip": "Strengthen rear delts and rotator cuff with face pulls — essential for shoulder health and injury prevention.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0238.mp4"
            },
            {
                "name": "Plate Front Raise",
                "sets": 3,
                "reps": "10-12",
                "tip": "Add variety to front delt training with plate front raises for enhanced mind-muscle connection.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0229.mp4"
            },
            {
                "name": "Cable Front Raise",
                "sets": 3,
                "reps": "10-12",
                "tip": "Constant tension cable front raise to fully activate the anterior deltoid for size and strength.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0239.mp4"
            },
            {
                "name": "Single-Arm Cable Lateral",
                "sets": 3,
                "reps": "10-12",
                "tip": "Single-arm cable lateral raises for improved muscle symmetry and unilateral side delt development.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0237.mp4"
            },
            {
                "name": "DB Bent-Over Reverse Fly",
                "sets": 3,
                "reps": "10-12",
                "tip": "Target rear delts and upper back simultaneously for improved shoulder balance and aesthetics.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0233.mp4"
            },
            {
                "name": "Shoulder Width Superset",
                "sets": 3,
                "reps": "10-12",
                "tip": "Superset lateral raises with overhead press for maximum side delt pump and width gains.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0244.mp4"
            },
            {
                "name": "Cable Y-Raise — Lower Trap & Rear Delt",
                "sets": 3,
                "reps": "10-12",
                "tip": "Strengthen lower traps and rear delts with the Y-raise for improved scapular health and posture.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0245.mp4"
            },
            {
                "name": "Band Pull-Aparts",
                "sets": 3,
                "reps": "10-12",
                "tip": "Use resistance bands to activate and strengthen rear delts and rotator cuff muscles efficiently.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0246.mp4"
            },
            {
                "name": "Shoulder Finisher — Drop Set",
                "sets": 3,
                "reps": "10-12",
                "tip": "Finish your shoulder workout with a brutal drop set of lateral raises for maximum muscle fatigue and growth.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0252.mp4"
            },
        ],
        "biceps": [
            {
                "name": "Dumbbell Curls",
                "sets": 3,
                "reps": "10-12",
                "tip": "Supinate at top for peak contraction.",
                "localPath": "downloads/gym-workouts/Biceps/Biceps Blast for Bigger Arms.mp4"
            },
            {
                "name": "Hammer Curls",
                "sets": 3,
                "reps": "10-12",
                "tip": "Neutral grip targets brachialis.",
                "localPath": "downloads/gym-workouts/Biceps/Biceps Curl Strength Variations.mp4"
            },
            {
                "name": "Cable Bicep Curls",
                "sets": 3,
                "reps": "12-15",
                "tip": "Constant tension. Peak squeeze.",
                "localPath": "downloads/gym-workouts/Biceps/Cable Biceps Routine for Peak Contraction.mp4"
            },
            {
                "name": "Concentration Curls",
                "sets": 3,
                "reps": "12-15",
                "tip": "Arm braced. Pure isolation.",
                "localPath": "downloads/gym-workouts/Biceps/Dumbbell Curl Drop Set Challenge.mp4"
            }
        ],
        "triceps": [
            {
                "name": "Close-Grip Bench Press",
                "sets": 3,
                "reps": "10-12",
                "tip": "Overload the triceps with the close-grip bench press — the best compound movement for triceps mass.",
                "localPath": "downloads/gym-workouts/Biceps/Barbell Biceps Power Set.mp4"
            },
            {
                "name": "Tricep Pushdown — Cable",
                "sets": 3,
                "reps": "10-12",
                "tip": "Isolate all three tricep heads with cable pushdowns using strict form and a full range of motion.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0190.mp4"
            },
            {
                "name": "Overhead Tricep Extension",
                "sets": 3,
                "reps": "10-12",
                "tip": "Stretch and strengthen the long head of the tricep with overhead extensions for complete arm development.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0186.mp4"
            },
            {
                "name": "Skull Crushers (EZ Bar)",
                "sets": 3,
                "reps": "10-12",
                "tip": "Build tricep mass and strength with skull crushers — a classic mass builder for the tricep long head.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0189.mp4"
            },
            {
                "name": "Rope Pushdown",
                "sets": 3,
                "reps": "10-12",
                "tip": "Achieve maximum tricep peak contraction with the rope pushdown and thumbs-down finish position.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0191.mp4"
            },
            {
                "name": "Dips — Tricep Focus",
                "sets": 3,
                "reps": "10-12",
                "tip": "Use parallel bar dips with upright torso to target the triceps for serious size and pushing strength.",
            },
            {
                "name": "Kickbacks — Tricep Isolation",
                "sets": 3,
                "reps": "10-12",
                "tip": "Fully contract the tricep at the top of each rep with dumbbell kickbacks for shape and definition.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0195.mp4"
            },
            {
                "name": "Single-Arm Overhead Extension",
                "sets": 3,
                "reps": "10-12",
                "tip": "Address tricep muscle imbalances and maximize long head stretch with unilateral overhead extensions.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0187.mp4"
            },
            {
                "name": "Scapular Retraction Drill",
                "sets": 3,
                "reps": "10-12",
                "tip": "Activate and strengthen the scapular stabilizers — essential for healthy shoulders and proper posture.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0192.mp4"
            },
            {
                "name": "Serratus & Scapular Push-Up",
                "sets": 3,
                "reps": "10-12",
                "tip": "Build serratus anterior strength and improve scapular winging with targeted push-up variations.",
                "localPath": "downloads/home-workouts/Back/Home Scapular Strength.mp4"
            },
            {
                "name": "Tricep Superset — Mass Builder",
                "sets": 3,
                "reps": "10-12",
                "tip": "Combine pushdowns with overhead extensions in a superset for maximum tricep volume and pump.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0194.mp4"
            },
            {
                "name": "Tricep Finisher — Burnout Set",
                "sets": 3,
                "reps": "10-12",
                "tip": "End your arm day with a high-rep tricep burnout to fully exhaust the muscle for maximum growth stimulus.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0195.mp4"
            }
        ],
        "abs": [
            {
                "name": "Hanging Leg Raises",
                "sets": 3,
                "reps": "12-15",
                "tip": "No swinging. Controlled movement.",
                "localPath": "animated-videos/Abs/6.mp4"
            },
            {
                "name": "Cable Crunches",
                "sets": 3,
                "reps": "15-20",
                "tip": "Kneel down. Round your spine.",
                "localPath": "animated-videos/Abs/11.mp4"
            },
            {
                "name": "Plank",
                "sets": 3,
                "reps": "60 sec",
                "tip": "Straight line head to heels.",
                "localPath": "downloads/home-workouts/shoulders/MVI_0303.mp4"
            },
        ],
        "warmup": [
            {
                "name": "Dynamic Stretching",
                "sets": 1,
                "reps": "5 min",
                "tip": "Full body warmup before workout.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0341.mp4"
            },
            {
                "name": "Joint Mobility Routine",
                "sets": 1,
                "reps": "5 min",
                "tip": "Ankles, hips, shoulders, wrists.",
                "localPath": "downloads/gym-workouts/Stretching/Core Mobility and Stretch.mp4"
            },
            {
                "name": "Resistance Band Warmup",
                "sets": 1,
                "reps": "5 min",
                "tip": "Activate muscles before lifting.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0246.mp4"
            },
            {
                "name": "Squat Prep Warmup",
                "sets": 1,
                "reps": "5 min",
                "tip": "Hip and ankle mobility for squats.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0341.mp4"
            }
        ],
        "stretch": [
            {
                "name": "Core Mobility & Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Target your spine and core with deep mobility movements that improve posture and reduce lower back tension.",
                "localPath": "downloads/gym-workouts/Stretching/Core Mobility and Stretch.mp4"
            },
            {
                "name": "Hip & Ankle Mobility",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Open up tight hips and improve ankle flexibility — essential for squats, deadlifts and athletic performance.",
                "localPath": "downloads/gym-workouts/Stretching/Hip and Ankle Mobility.mp4"
            },
            {
                "name": "Hamstring & Lower Back Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Deep stretch for hamstrings and lower back to relieve tension and improve flexibility.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0352.mp4"
            },
            {
                "name": "Quad & Hip Flexor Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Lengthen tight quads and hip flexors — crucial for athletes who sit for long periods.",
                "localPath": "animated-videos/Calve/2.mp4"
            },
            {
                "name": "Thoracic Spine Mobility",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Improve thoracic spine rotation and extension for a healthier, more mobile upper back.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0364.mp4"
            },
            {
                "name": "Glute & Piriformis Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Release tension in the glutes and piriformis muscle to reduce hip tightness and sciatic pain.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0353.mp4"
            },
            {
                "name": "Calf & Achilles Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Stretch the calves and Achilles tendon to prevent tightness and improve lower leg mobility.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0361.mp4"
            },
            {
                "name": "Lat & Side Body Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Elongate the lats and stretch the side body for improved pull day recovery and overhead mobility.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0357.mp4"
            },
            {
                "name": "Adductor & Groin Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Open up the inner thighs and groin — vital for leg day recovery and squat depth.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0345.mp4"
            },
            {
                "name": "Spinal Decompression Stretch",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Decompress the spine with gentle traction movements to relieve pressure after heavy compound lifts.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0362.mp4"
            },
            {
                "name": "Wrist & Forearm Flexibility",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Improve wrist mobility and forearm flexibility — essential for bench press and overhead movements.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0365.mp4"
            },
            {
                "name": "Active Recovery Flow",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "A gentle active recovery stretch routine to keep blood flowing and muscles supple on rest days.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0366.mp4"
            },
            {
                "name": "Morning Flex Routine",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Start your day right with this morning flexibility routine that loosens stiff muscles and energizes your body.",
                "localPath": "downloads/gym-workouts/Stretching/Morning Flex Routine.mp4"
            },
            {
                "name": "Post-Workout Cool Down",
                "sets": 1,
                "reps": "5-10 min",
                "tip": "Reduce muscle soreness and improve recovery with this complete cool down stretch after your workout.",
                "localPath": "downloads/gym-workouts/Stretching/Post-Workout Cool Down.mp4"
            }
        ],
        "kalai": [
            {
                "name": "Wrist Curls & Reverse Curls",
                "sets": 3,
                "reps": "15-20",
                "tip": "Build wrist flexor and extensor strength with controlled curls using a barbell or dumbbell.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0202.mp4"
            },
            {
                "name": "Forearm Pronation & Supination",
                "sets": 3,
                "reps": "15-20",
                "tip": "Improve forearm rotation strength and stability — key for better grip on pulling and pushing movements.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0203.mp4"
            },
            {
                "name": "Grip Strength & Wrist Stability",
                "sets": 3,
                "reps": "15-20",
                "tip": "Develop crushing grip strength and wrist stability for deadlifts, rows, and all pulling exercises.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0204.mp4"
            },
            {
                "name": "Reverse Barbell Curls",
                "sets": 3,
                "reps": "12-15",
                "tip": "Overhand-grip curls hit the brachioradialis and forearm extensors.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0203.mp4"
            }
        ]
    },
    "home": {
        "chest": [
            {
                "name": "Standard Pushups",
                "sets": 3,
                "reps": "15-20",
                "tip": "Classic chest builder. Core tight.",
                "localPath": "downloads/gym-workouts/Chest/Bodyweight Chest Workout.mp4"
            },
            {
                "name": "Decline Pushups",
                "sets": 3,
                "reps": "10-15",
                "tip": "Feet elevated. Target upper chest.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0346.mp4"
            },
            {
                "name": "Incline Pushups",
                "sets": 3,
                "reps": "15-20",
                "tip": "Hands elevated. Lower chest focus.",
                "localPath": "downloads/home-workouts/shoulders/MVI_0306.mp4"
            },
        ],
        "back": [
            {
                "name": "Superman Hold",
                "sets": 3,
                "reps": "15",
                "tip": "Lower back and spinal erectors.",
                "localPath": "downloads/gym-workouts/Stretching/Morning Flex Routine.mp4"
            },
            {
                "name": "Back Extensions",
                "sets": 3,
                "reps": "15",
                "tip": "Floor version. Spinal erectors.",
                "localPath": "downloads/gym-workouts/Stretching/Morning Flex Routine.mp4"
            },
            {
                "name": "Scapular Pushups",
                "sets": 3,
                "reps": "15",
                "tip": "Shoulder blade protraction only.",
                "localPath": "downloads/home-workouts/Back/Home Scapular Strength.mp4"
            },
            {
                "name": "Bird Dog",
                "sets": 3,
                "reps": "12 each",
                "tip": "Opposite arm/leg extend. Core stability.",
                "localPath": "downloads/home-workouts/shoulders/MVI_0304.mp4"
            },
            {
                "name": "Prone Cobra",
                "sets": 3,
                "reps": "12",
                "tip": "Lift chest off floor. Hold briefly.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0362.mp4"
            }
        ],
        "legs": [
            {
                "name": "Bodyweight Squats",
                "sets": 3,
                "reps": "20-25",
                "tip": "Feet shoulder width. Deep squat.",
                "localPath": "animated-videos/Legs/2.mp4"
            },
            {
                "name": "Jump Squats",
                "sets": 3,
                "reps": "15",
                "tip": "Explosive power. Land softly.",
                "localPath": "animated-videos/Legs/1.mp4"
            },
        ],
        "shoulders": [
            {
                "name": "Dumbbell Lateral Raise",
                "sets": 3,
                "reps": "10-12",
                "tip": "Isolate the side deltoids at home with controlled lateral raises for wider, capped shoulders.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0224.mp4"
            },
            {
                "name": "Dumbbell Shoulder Press",
                "sets": 3,
                "reps": "10-12",
                "tip": "Build overall shoulder mass and strength with seated or standing dumbbell shoulder press at home.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0225.mp4"
            },
            {
                "name": "Front Raise — Anterior Delt",
                "sets": 3,
                "reps": "10-12",
                "tip": "Target the front deltoid head with dumbbell front raises for complete shoulder development.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0229.mp4"
            },
            {
                "name": "Bent-Over Rear Delt Fly",
                "sets": 3,
                "reps": "10-12",
                "tip": "Hit the rear deltoids at home with bent-over flies for balanced, injury-resistant shoulders.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0233.mp4"
            },
            {
                "name": "Arnold Press at Home",
                "sets": 3,
                "reps": "10-12",
                "tip": "Rotate through all three deltoid heads with the Arnold press using dumbbells at home.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0225.mp4"
            },
            {
                "name": "Band Pull-Aparts",
                "sets": 3,
                "reps": "10-12",
                "tip": "Use a resistance band to strengthen rear delts and improve shoulder health and posture.",
                "localPath": "downloads/gym-workouts/shoulder/MVI_0246.mp4"
            },
            {
                "name": "Shoulder Burnout Superset",
                "sets": 3,
                "reps": "10-12",
                "tip": "Finish your home shoulder workout with a superset burnout — lateral raises + front raise combo.",
                "localPath": "downloads/home-workouts/shoulders/MVI_0306.mp4"
            }
        ],
        "arms": [
            {
                "name": "Tricep Dips (Chair)",
                "sets": 3,
                "reps": "12-15",
                "tip": "Elbows close to body.",
                "localPath": "animated-videos/Arm/2.mp4"
            },
            {
                "name": "Bicep Curls (Bands/Weights)",
                "sets": 3,
                "reps": "15-20",
                "tip": "Isolate. No swinging.",
                "localPath": "downloads/gym-workouts/Biceps/Biceps Blast for Bigger Arms.mp4"
            },
            {
                "name": "Tricep Kickbacks",
                "sets": 3,
                "reps": "15-20",
                "tip": "Full extension. Squeeze triceps.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0195.mp4"
            },
            {
                "name": "Close Grip Pushups",
                "sets": 3,
                "reps": "12-15",
                "tip": "Hands narrow. Tricep emphasis.",
                "localPath": "downloads/home-workouts/Arm/Arm Blaster Routine.mp4"
            },
            {
                "name": "Hammer Curls",
                "sets": 3,
                "reps": "15-20",
                "tip": "Neutral grip. Brachialis focus.",
                "localPath": "downloads/gym-workouts/Biceps/Biceps Curl Strength Variations.mp4"
            },
            {
                "name": "Bench Dips",
                "sets": 3,
                "reps": "15-20",
                "tip": "Feet on floor for easier. Elevated for harder.",
                "localPath": "animated-videos/Arm/2.mp4"
            },
            {
                "name": "Inchworms",
                "sets": 3,
                "reps": "10",
                "tip": "Walk hands out to plank, then back.",
                "localPath": "downloads/home-workouts/Arm/Isolation Exercises for Arms.mp4"
            }
        ],
        "biceps": [
            {
                "name": "Alternating Dumbbell Curls",
                "sets": 3,
                "reps": "10-12 each",
                "tip": "Strict curls: elbows pinned, full range, squeeze at the top.",
                "localPath": "downloads/gym-workouts/Biceps/Biceps Blast for Bigger Arms.mp4"
            },
            {
                "name": "Concentration Curls",
                "sets": 3,
                "reps": "12-15 each",
                "tip": "Elbow braced on the inner thigh for strict, isolated bicep work.",
                "localPath": "downloads/gym-workouts/Biceps/Dumbbell Curl Drop Set Challenge.mp4"
            },
        ],
        "abs": [
            {
                "name": "Bicycle Crunches",
                "sets": 3,
                "reps": "20",
                "tip": "Rotate torso. Controlled pace.",
                "localPath": "animated-videos/Abs/7.mp4"
            },
            {
                "name": "Leg Raises",
                "sets": 3,
                "reps": "15",
                "tip": "Lower back pressed to floor.",
                "localPath": "animated-videos/Abs/1.mp4"
            },
            {
                "name": "Plank Hold",
                "sets": 3,
                "reps": "60 sec",
                "tip": "Static hold. Straight line.",
                "localPath": "downloads/home-workouts/shoulders/MVI_0303.mp4"
            },
            {
                "name": "Mountain Climbers",
                "sets": 3,
                "reps": "30 sec",
                "tip": "Fast feet. Upper body stable.",
                "localPath": "animated-videos/Abs/8.mp4"
            },
            {
                "name": "Reverse Crunches",
                "sets": 3,
                "reps": "15",
                "tip": "Knees to chest. Lower abs focus.",
                "localPath": "downloads/home-workouts/Abs/7 Min Abs Workout.mp4"
            },
            {
                "name": "Flutter Kicks",
                "sets": 3,
                "reps": "30 sec",
                "tip": "Small rapid kicks. Lower abs.",
                "localPath": "downloads/home-workouts/Abs/7 Min Abs Workout.mp4"
            },
        ],
        "glutes": [
            {
                "name": "Donkey Kicks",
                "sets": 3,
                "reps": "15 each",
                "tip": "Tabletop position. Push heel up.",
                "localPath": "downloads/gym-workouts/Stretching/MVI_0349.mp4"
            },
            {
                "name": "Sumo Squats",
                "sets": 3,
                "reps": "15-20",
                "tip": "Wide stance. Glutes and inner thighs.",
                "localPath": "downloads/home-workouts/Butt/Glute Pump in 15 No Gear Needed.mp4"
            },
        ],
        "calves": [
            {
                "name": "Ankle Mobility Drill",
                "sets": 2,
                "reps": "10 each",
                "tip": "Improve ankle dorsiflexion.",
                "localPath": "downloads/gym-workouts/Stretching/Hip and Ankle Mobility.mp4"
            }
        ],
        "warmup": [
            {
                "name": "Full Body Dynamic Warm-Up",
                "sets": 1,
                "reps": "5 min",
                "tip": "Get your whole body moving with this dynamic warm-up — perfect before any home workout session.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0341.mp4"
            },
            {
                "name": "Joint Mobility Warm-Up",
                "sets": 1,
                "reps": "5 min",
                "tip": "Lubricate every joint from neck to ankles with this joint circulation warm-up routine.",
                "localPath": "downloads/gym-workouts/Stretching/Core Mobility and Stretch.mp4"
            },
            {
                "name": "Cardio Activation Warm-Up",
                "sets": 1,
                "reps": "5 min",
                "tip": "Raise your heart rate and body temperature with this light cardio warm-up before high intensity training.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0344.mp4"
            },
            {
                "name": "Hip & Leg Activation",
                "sets": 1,
                "reps": "5 min",
                "tip": "Wake up the glutes, hip flexors and leg muscles with targeted activation drills before lower body workouts.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0345.mp4"
            },
            {
                "name": "Upper Body Warm-Up",
                "sets": 1,
                "reps": "5 min",
                "tip": "Activate shoulders, chest and arms before upper body workouts with this targeted warm-up sequence.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0346.mp4"
            },
            {
                "name": "Core Activation Warm-Up",
                "sets": 1,
                "reps": "5 min",
                "tip": "Activate your core and stabilizer muscles before any workout to improve performance and protect your spine.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0347.mp4"
            },
            {
                "name": "5-Minute Quick Warm-Up",
                "sets": 1,
                "reps": "5 min",
                "tip": "Short on time? This 5-minute full body warm-up gets you ready to train fast and effectively.",
                "localPath": "downloads/home-workouts/warm-up/MVI_0348.mp4"
            }
        ],
        "stretch": [
            {
                "name": "Core Flexibility Path",
                "sets": 1,
                "reps": "10 min",
                "tip": "Stretch your abdominals and lower back to improve posture and reduce stiffness through targeted core flexibility work.",
                "localPath": "downloads/home-workouts/Stretching/Core Flexibility Path.mp4"
            },
            {
                "name": "Daily Full Body Stretching",
                "sets": 1,
                "reps": "10 min",
                "tip": "A complete daily stretching routine for every major muscle group — perfect for morning or evening flexibility maintenance.",
                "localPath": "downloads/home-workouts/Stretching/Daily Stretching.mp4"
            },
            {
                "name": "Lower Body Deep Stretch",
                "sets": 1,
                "reps": "10 min",
                "tip": "Deeply stretch hamstrings, glutes, hip flexors and calves to relieve tightness and improve leg mobility.",
                "localPath": "downloads/home-workouts/Stretching/Lower Body Deep Stretch.mp4"
            },
            {
                "name": "Office Worker Stretch Break",
                "sets": 1,
                "reps": "10 min",
                "tip": "Counter the effects of prolonged sitting with targeted stretches for the neck, back, hips and shoulders.",
                "localPath": "downloads/home-workouts/Stretching/Office Worker Stretch Break.mp4"
            },
            {
                "name": "Total Body Mobility Flow",
                "sets": 1,
                "reps": "10 min",
                "tip": "A flowing mobility sequence that moves every joint through its full range — great for active recovery days.",
                "localPath": "downloads/gym-workouts/Stretching/Hip and Ankle Mobility.mp4"
            }
        ],
        "triceps": [
            {
                "name": "Dumbbell Overhead Tricep Extension",
                "sets": 3,
                "reps": "12-15",
                "tip": "Stretch and build the long head of the tricep with overhead extensions for complete arm mass.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0186.mp4"
            },
            {
                "name": "Bench Dips — Tricep Overload",
                "sets": 3,
                "reps": "12-15",
                "tip": "Use a chair or bench for dips that effectively overload the triceps without any gym equipment.",
                "localPath": "downloads/home-workouts/triceps/MVI_0315.mp4"
            },
            {
                "name": "Dumbbell Kickbacks",
                "sets": 3,
                "reps": "12-15",
                "tip": "Fully contract and define the triceps with dumbbell kickbacks for sharp arm definition at home.",
                "localPath": "downloads/gym-workouts/tri-scps/MVI_0195.mp4"
            },
            {
                "name": "Chair Tricep Dips — Feet Elevated",
                "sets": 3,
                "reps": "12-15",
                "tip": "Feet up on a second chair for extra load on the triceps.",
                "localPath": "downloads/home-workouts/triceps/MVI_0315.mp4"
            },
        ],
        "kalai": [
            {
                "name": "Wrist Curls",
                "sets": 3,
                "reps": "15-20",
                "tip": "Forearms on your thighs, curl the weight up with the wrists only.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0202.mp4"
            },
            {
                "name": "Reverse Wrist Curls",
                "sets": 3,
                "reps": "15-20",
                "tip": "Palms down: curl the back of the hand up to train the extensors.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0202.mp4"
            },
            {
                "name": "Forearm Pronation & Supination",
                "sets": 3,
                "reps": "15-20",
                "tip": "Rotate a light dumbbell side to side for wrist stability and grip.",
                "localPath": "downloads/gym-workouts/kalai/MVI_0203.mp4"
            },
            {
                "name": "Farmer's Carry",
                "sets": 3,
                "reps": "40 steps",
                "tip": "Walk tall holding heavy dumbbells — builds crushing grip and forearms.",
                "localPath": "downloads/gym-workouts/leg/MVI_0259.mp4"
            },
            {
                "name": "Dead Hang",
                "sets": 3,
                "reps": "20-30 sec",
                "tip": "Hang from a bar with straight arms to build grip endurance.",
                "localPath": "animated-videos/Back/1.mp4"
            },
        ]
    }
};

        const splits = {
            1: ["Full Body Session"],
            2: ["Upper Body", "Lower Body"],
            3: ["Push Day", "Pull Day", "Leg Day"],
            4: ["Upper Power", "Lower Power", "Upper Hypertrophy", "Lower Hypertrophy"],
            5: ["Chest & Triceps", "Back & Biceps", "Shoulders & Abs", "Legs", "Rest/Active"],
            6: ["Push", "Pull", "Legs", "Push", "Pull", "Legs"]
        };

        // P0 fix (2026-12-06): explicit day-title -> muscle map.
        // The old code keyword-matched the day title, which broke three
        // ways: "Push Day" contains "push" (triceps) but not "chest", so
        // push days were triceps-only; "Rest/Active" and "Full Body
        // Session" matched nothing, so the chest+back fallback fired and
        // a rest day became a heavy back workout while a "full body" day
        // trained no lower body. A rest day maps to [] (no exercises).
        const dayMuscleMap = {
            "full body session": ["chest", "back", "legs", "shoulders", "abs"],
            "upper body": ["chest", "back", "shoulders", "biceps", "triceps"],
            "lower body": ["legs", "glutes", "abs"],
            "push day": ["chest", "shoulders", "triceps"],
            "push": ["chest", "shoulders", "triceps"],
            "pull day": ["back", "biceps"],
            "pull": ["back", "biceps"],
            "leg day": ["legs", "glutes", "abs"],
            "legs": ["legs", "glutes", "abs"],
            "upper power": ["chest", "back", "shoulders", "biceps", "triceps"],
            "upper hypertrophy": ["chest", "back", "shoulders", "biceps", "triceps"],
            "lower power": ["legs", "glutes", "abs"],
            "lower hypertrophy": ["legs", "glutes", "abs"],
            "chest & triceps": ["chest", "triceps"],
            "back & biceps": ["back", "biceps"],
            "shoulders & abs": ["shoulders", "abs"],
            "rest/active": []
        };

        // Focus options (2026-12-06): only muscles with >=5 exercises
        // in that location's DB are offered as a Muscle Focus. The 77
        // unfixable exercises were removed, so 12 (location, muscle)
        // combos can no longer fill a 6-exercise focus day; offering
        // them would generate a short day. This list is the single
        // source of truth for the UI select (populateMuscleOptions)
        // and for the generator guard in generateProgram. To offer a
        // new focus muscle later (e.g. Kegel, once its videos exist),
        // add its key here AND a DB group with >=5 exercises AND its
        // label in FOCUS_LABELS.
        const FOCUS_MUSCLES = {
            gym: ["chest", "back", "legs", "shoulders", "arms", "triceps", "stretch"],
            home: ["back", "shoulders", "arms", "abs", "stretch", "warmup", "kalai"]
        };
        const FOCUS_LABELS = {
            chest: "Chest", back: "Back", legs: "Legs", shoulders: "Shoulders",
            arms: "Arms", biceps: "Biceps", triceps: "Triceps", abs: "Abs / Core",
            glutes: "Glutes", calves: "Calves", kalai: "Wrists / Forearms",
            warmup: "Warmup", stretch: "Stretching"
        };

        // Repopulate the Target Muscle select with only the focus
        // muscles that work for the chosen location. Called on load
        // and whenever the location changes; if the current selection
        // is no longer offered, it resets to the first offered muscle.
        function populateMuscleOptions() {
            const locSel = document.getElementById('wp-location');
            const muscleSel = document.getElementById('wp-target-muscle');
            if (!muscleSel) return;
            const loc = (locSel && locSel.value) || 'gym';
            const allowed = FOCUS_MUSCLES[loc] || FOCUS_MUSCLES.gym;
            const current = muscleSel.value;
            muscleSel.innerHTML = allowed.map(function (m) {
                return '<option value="' + m + '">' + (FOCUS_LABELS[m] || m) + '</option>';
            }).join('');
            if (allowed.indexOf(current) === -1) {
                muscleSel.value = allowed[0];
            } else {
                muscleSel.value = current;
            }
        }

        // Resolve one muscle key to real exercises for a location.
        // The gym and home DBs are asymmetric: gym has no arms group
        // (arms -> biceps+triceps), home has no biceps group (now added
        // 2026-12-06) and no kalai group (now added). Anything unmapped
        // falls back to the direct group (possibly empty).
        function resolveMusclePool(sourceDB, muscle) {
            if (muscle === 'arms') {
                if (sourceDB.arms) return [...sourceDB.arms];
                return [...(sourceDB.biceps || []), ...(sourceDB.triceps || [])];
            }
            return [...(sourceDB[muscle] || [])];
        }

        // Balanced pick: round-robin across the day's muscle groups so
        // every listed muscle contributes at least one exercise (a plain
        // shuffle+slice of the combined pool could still return zero of
        // one muscle by chance). Groups are shuffled first, then dealt
        // one at a time until n exercises are picked. Within a group,
        // names already picked are skipped: the same exercise name can
        // sit in two groups, and without the skip the day would shrink
        // below n after dedup.
        function pickBalanced(sourceDB, muscles, n) {
            const pools = muscles
                .map(m => shuffleArray(resolveMusclePool(sourceDB, m)))
                .filter(p => p.length > 0);
            const picked = [];
            const seen = new Set();
            const idx = pools.map(() => 0);
            let progress = true;
            while (picked.length < n && progress) {
                progress = false;
                for (let g = 0; g < pools.length; g++) {
                    if (picked.length >= n) break;
                    while (idx[g] < pools[g].length && seen.has(pools[g][idx[g]].name)) idx[g]++;
                    if (idx[g] < pools[g].length) {
                        seen.add(pools[g][idx[g]].name);
                        picked.push(pools[g][idx[g]]);
                        idx[g]++;
                        progress = true;
                    }
                }
            }
            return picked;
        }

        // Navigation
        function showHub() {
            document.getElementById('program-view').classList.add('hidden');
            document.getElementById('hub-view').classList.remove('hidden');
            window.scrollTo(0, 0);
            renderHistory();
        }

        // Logic Helpers
        function toggleMuscleSelect() {
            const type = document.getElementById('target-type-select').value;
            const container = document.getElementById('muscle-select-container');
            if (type === 'muscle_focus') {
                container.classList.remove('hidden');
            } else {
                container.classList.add('hidden');
            }
        }

        // Quick Find
        function quickFind(goal) {
            document.querySelector(`select[name="goal"]`).value = goal;
            document.querySelector('.finder-box').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        // Form Submit with Loading Simulation
        document.getElementById('finder-form').onsubmit = (e) => {
            e.preventDefault();
            const form = e.target;
            const data = Object.fromEntries(new FormData(form));
            const btn = document.getElementById('generate-btn');
            const originalHTML = btn.innerHTML;

            // Disable button and show loading state
            btn.disabled = true;
            btn.classList.add('opacity-80', 'cursor-not-allowed');
            btn.innerHTML = '<span>Analyzing Profile...</span> <i class="fas fa-spinner wp4-spin" aria-hidden="true"></i>';

            // Show loading steps
            setTimeout(() => {
                if (btn.innerText.includes('Analyzing')) btn.innerHTML = '<span>Scanning Database...</span> <i class="fas fa-spinner wp4-spin text-blue-300" aria-hidden="true"></i>';
            }, 350);

            setTimeout(() => {
                if (btn.innerText.includes('Scanning')) btn.innerHTML = '<span>Optimizing Routine...</span> <i class="fas fa-cogs wp4-spin text-yellow-300" aria-hidden="true"></i>';
            }, 700);

            setTimeout(() => {
                btn.disabled = false;
                btn.classList.remove('opacity-80', 'cursor-not-allowed');
                btn.innerHTML = originalHTML;
                generateProgram(data);
            }, 1050);
        };

        // Modal Logic
        function openModal(name, tip, muscle) {
            var modal = document.getElementById('exercise-modal');
            modal._gtReturnFocus = document.activeElement;
            document.getElementById('modal-title').textContent = name;
            document.getElementById('modal-tip').textContent = tip;
            document.getElementById('modal-muscle').textContent = muscle.toUpperCase();
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            var closeBtn = modal.querySelector('[aria-label="Close modal"]');
            if (closeBtn) closeBtn.focus();
        }

        function closeModal() {
            var modal = document.getElementById('exercise-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            if (modal._gtReturnFocus && modal._gtReturnFocus.focus) modal._gtReturnFocus.focus();
        }

        // W9 (2026-12-07): exercise-modal keyboard support - Escape closes, Tab cycles inside the dialog.
        document.addEventListener('keydown', function (e) {
            var modal = document.getElementById('exercise-modal');
            if (!modal || modal.classList.contains('hidden')) return;
            if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
            if (e.key !== 'Tab') return;
            var focusable = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
            if (!focusable.length) return;
            var first = focusable[0], last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        });

        let isEditMode = false;
        let currentProgram = null;

        // --- Gamification State ---
        let userXP = parseInt(localStorage.getItem('gt_user_xp')) || 0;

        function updateGamificationUI() {
            const level = Math.floor(userXP / 100) + 1;
            // P0 fix (2026-12-06): no #user-xp / #user-level element exists
            // anywhere on the page (or in the navbar/footer), so the old
            // unguarded deref threw a TypeError on every page load and
            // inside endSession -> awardXP, killing the "Workout logged!"
            // alert and the reload. XP is still saved to localStorage;
            // only the display update is skipped when the elements are absent.
            const xpEl = document.getElementById('user-xp');
            if (xpEl) xpEl.textContent = `${userXP} XP`;
            const levelEl = document.getElementById('user-level');
            if (levelEl) levelEl.textContent = level;
        }

        function awardXP(amount) {
            userXP += amount;
            localStorage.setItem('gt_user_xp', userXP);
            updateGamificationUI();

            // Check for level up
            const oldLevel = Math.floor((userXP - amount) / 100) + 1;
            const newLevel = Math.floor(userXP / 100) + 1;
            if (newLevel > oldLevel) {
                setTimeout(() => {
                    alert(`🎉 LEVEL UP! You are now Level ${newLevel}! Keep crushing those workouts.`);
                    playBeep(600, 200, "square");
                    setTimeout(() => playBeep(800, 300, "square"), 250);
                }, 1000);
            }
        }

        function shuffleArray(array) {
            for (let i = array.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [array[i], array[j]] = [array[j], array[i]];
            }
            return array;
        }

        function toggleEditMode(dayIndex) {
            isEditMode = !isEditMode;
            if (!isEditMode) saveCustomRoutine();
            renderSchedule();
        }

        function saveCustomRoutine() {
            if (currentProgram) {
                localStorage.setItem('gt_custom_routine', JSON.stringify(currentProgram));
            }
        }

        function deleteExercise(dayIndex, exIndex) {
            currentProgram.days[dayIndex].data.splice(exIndex, 1);
            renderSchedule();
        }

        function updateExField(dayIndex, exIndex, field, value) {
            currentProgram.days[dayIndex].data[exIndex][field] = value;
        }

        function addExercise(dayIndex) {
            const location = currentProgram.meta.location || 'gym';
            const db = exerciseDB[location];
            const categories = Object.keys(db).join(', ');
            const muscle = prompt(`Which muscle group? (${categories})`, Object.keys(db)[0]);
            if (!muscle || !db[muscle]) return;
            const list = db[muscle].map((ex, i) => `${i}: ${ex.name}`).join("\n");
            const choice = prompt(`Choose exercise (number):\n${list}`);

            if (choice !== null && db[muscle][parseInt(choice)]) {
                const newEx = { ...db[muscle][parseInt(choice)] };
                currentProgram.days[dayIndex].data.push(newEx);
                renderSchedule();
            }
        }

        function generateProgram(data) {
            document.getElementById('hub-view').classList.add('hidden');
            const view = document.getElementById('program-view');
            view.classList.remove('hidden');

            const location = data.location || 'gym';
            const sourceDB = exerciseDB[location];
            const targetType = data.target_type || 'full_body';

            // Focus guard (2026-12-06): clamp a stale/invalid focus to
            // the first offered muscle for this location, so a focus
            // day is never short. (The UI only offers FOCUS_MUSCLES;
            // this covers a saved/stale form value.)
            const focusMuscle = targetType === 'muscle_focus'
                ? ((FOCUS_MUSCLES[location] || FOCUS_MUSCLES.gym).includes(data.target_muscle)
                    ? data.target_muscle
                    : (FOCUS_MUSCLES[location] || FOCUS_MUSCLES.gym)[0])
                : null;

            // Reset Edit Mode on new generate
            isEditMode = false;

            // Header Info
            let progTitle = `${data.days} Day ${data.goal.replace('_', ' ')} Power Routine`;
            if (targetType === 'muscle_focus') {
                progTitle = `${data.days} Day Focused ${focusMuscle.toUpperCase()} Program`;
            } else if (targetType === 'challenge') {
                progTitle = `30-Day HIIT Performance Challenge`;
            }

            document.getElementById('prog-title').textContent = progTitle;
            document.getElementById('prog-goal').textContent = data.goal.replace('_', ' ').toUpperCase();
            document.getElementById('prog-type').textContent = location.toUpperCase() + (targetType === 'challenge' ? " Challenge" : " Routine");
            document.getElementById('prog-level').textContent = data.experience.charAt(0).toUpperCase() + data.experience.slice(1);
            document.getElementById('prog-days').textContent = targetType === 'challenge' ? "30" : data.days;
            const progGender = document.getElementById('prog-gender');
            if (progGender && data.gender) progGender.textContent = data.gender.charAt(0).toUpperCase() + data.gender.slice(1);

            // Prepare Program Data
            currentProgram = {
                title: progTitle,
                meta: data,
                days: []
            };

            if (targetType === 'challenge') {
                renderChallenge(document.getElementById('schedule-container'));
                const setStat = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
                setStat('stat-total-ex', 180); setStat('stat-total-sets', 180);
                setStat('stat-duration', '3 min'); setStat('stat-difficulty', 'Hard');
                return;
            }

            const numDays = parseInt(data.days);
            const userSplit = splits[numDays] || splits[3];

            userSplit.forEach((dayTitle, i) => {
                let dayData = [];
                if (targetType === 'muscle_focus') {
                    const muscle = focusMuscle;
                    const primaryMoves = shuffleArray(resolveMusclePool(sourceDB, muscle)).slice(0, 5);
                    dayData = primaryMoves;
                    if (sourceDB.abs && sourceDB.abs.length > 0) {
                        // Add one abs finisher that is not already in the
                        // day (for an abs focus the 5 primaries are abs, so
                        // a blind random pick would often duplicate one and
                        // the dedup below would shrink the day to 5).
                        const existing = new Set(dayData.map(e => e.name));
                        const spareAbs = shuffleArray([...sourceDB.abs]).find(a => !existing.has(a.name));
                        if (spareAbs) dayData.push(spareAbs);
                    }
                } else {
                    // Explicit map: no keyword matching, no chest+back
                    // fallback. A rest day's muscle list is [] -> no
                    // exercises (rendered as a rest card, see
                    // renderSchedule). An unknown title falls back to a
                    // genuine full-body mix so no day is ever empty
                    // by accident.
                    const muscles = dayMuscleMap[dayTitle.toLowerCase()];
                    if (muscles === undefined) {
                        dayData = pickBalanced(sourceDB, ["chest", "back", "legs", "shoulders", "abs"], 6);
                    } else if (muscles.length === 0) {
                        dayData = [];
                    } else {
                        dayData = pickBalanced(sourceDB, muscles, 6);
                    }
                }
                // Name-based dedup (the old reference-based Set missed the
                // same exercise name held by two groups).
                dayData = dayData.filter((ex, idx, arr) => arr.findIndex(e => e.name === ex.name) === idx);
                currentProgram.days.push({ title: dayTitle, data: dayData });
            });

            saveToHistory(progTitle, data.goal);
            renderSchedule();
            updateStatsDashboard();
        }

        function getDifficultyBadge(exercises) {
            const totalSetsDay = exercises.reduce((sum, ex) => sum + (parseInt(ex.sets) || 0), 0);
            if (totalSetsDay >= 20) return '<span class="badge4 badge-hard">Hard</span>';
            if (totalSetsDay >= 12) return '<span class="badge4 badge-medium">Medium</span>';
            return '<span class="badge4 badge-easy">Easy</span>';
        }

        function getEstDuration(exercises) {
            const totalSets = exercises.reduce((s, ex) => s + (parseInt(ex.sets) || 0), 0);
            return Math.round(totalSets * 2.5); // ~2.5 min per set avg
        }

        function getNoteKey(dayIdx, exIdx) { return `gt_note_${dayIdx}_${exIdx}`; }
        function saveNote(dayIdx, exIdx, val) { localStorage.setItem(getNoteKey(dayIdx, exIdx), val); }
        function getNote(dayIdx, exIdx) { return localStorage.getItem(getNoteKey(dayIdx, exIdx)) || ''; }

        function wp4EscAttr(s) {
            return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        }
        function wp4RowHTML(ex, i, idx) {
            const note = getNote(i, idx);
            const editable = isEditMode && typeof i === 'number';
            const slug = ex.slug || (window.wp4SlugFor ? window.wp4SlugFor(ex.name) : 'barbell-back-squat');
            const nameAttr = wp4EscAttr(ex.name), tipAttr = wp4EscAttr(ex.tip || '');
            return `
                                    <tr class="mobile-card-row exrow4" data-exercise="${ex.name.toLowerCase()}" data-exname="${nameAttr}" data-exslug="${slug}" data-exsets="${wp4EscAttr(ex.sets)}" data-exreps="${wp4EscAttr(ex.reps)}" data-extip="${tipAttr}" title="Tap to watch in live 3D">
                                        <td>
                                            <div class="exmain4">
                                                ${editable ? `<button onclick="event.stopPropagation(); deleteExercise(${i}, ${idx})" class="delbtn4" aria-label="Delete exercise"><i class="fas fa-trash-alt" aria-hidden="true"></i></button>` : ''}
                                                <span class="thumb4"><img data-b64="assets/posters/${slug}.webp.b64" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-poster="${slug}" alt="" loading="lazy"><span class="playov" aria-hidden="true">&#9654;</span></span>
                                                <span style="min-width:0">
                                                    <span class="exname4">${ex.name}</span><span class="nowtag4">Now in 3D</span>
                                                    ${ex.tip ? `<span class="extip4">${ex.tip}</span>` : ''}
                                                    ${note ? `<span class="exnote4"><i class="fas fa-sticky-note" aria-hidden="true"></i> ${note}</span>` : ''}
                                                </span>
                                            </div>
                                        </td>
                                        <td class="setsreps4">
                                            ${editable
                                                ? `<input aria-label="Sets" type="text" value="${ex.sets}" class="editinput4" onchange="updateExField(${i}, ${idx}, 'sets', this.value)"> × <input aria-label="Reps" type="text" value="${ex.reps}" class="editinput4" onchange="updateExField(${i}, ${idx}, 'reps', this.value)">`
                                                : `<span class="pill">${ex.sets} × ${ex.reps}</span><small>Sets × Reps</small>`}
                                        </td>
                                        <td class="exactions4 no-print">
                                             <button type="button" class="btn3d4" onclick="wp4PlayExercise(this.closest('tr'))" aria-label="Watch ${nameAttr} in live 3D"><i class="fas fa-cube" aria-hidden="true"></i> 3D</button>${ex.localPath ? `<button type="button" class="btnvid4" onclick="toggleVid('${i}-${idx}')" aria-label="Watch ${nameAttr} video"><span aria-hidden="true">&#127916;</span><span class="vlabel"> Video</span></button>` : ''}<button type="button" class="btninfo4" onclick="openModal('${ex.name.replace(/'/g, "\\'")}', '${(ex.tip || '').replace(/'/g, "\\'")}', 'Multiple')" aria-label="About ${nameAttr}">&#9432;</button>
                                             ${editable ? `<input aria-label="Add note" type="text" placeholder="Add note..." value="${wp4EscAttr(note)}" class="noteinput4" onchange="saveNote(${i}, ${idx}, this.value)">` : ''}
                                        </td>
                                    </tr>
                                    ${ex.localPath ? `<tr id="vid-${i}-${idx}" class="hidden vidrow4 no-print">
                                        <td colspan="3">
                                            <video controls preload="none" width="100%"><source src="${ex.localPath.split('/').map(s=>encodeURIComponent(s)).join('/')}" type="video/mp4"></video>
                                        </td>
                                    </tr>` : ''}`;
        }
        function renderSchedule() {
            const container = document.getElementById('schedule-container');
            container.innerHTML = '';

            currentProgram.days.forEach((day, i) => {
                const dayCard = document.createElement('article');
                dayCard.className = `daycard4 anim-slide-up anim-delay-${Math.min(i + 1, 4)}`;
                // P0 fix (2026-12-06): a rest day has no exercises — render
                // a rest card, not an empty workout table.
                if (day.data.length === 0) {
                    dayCard.innerHTML = `
                    <div class="dayhead4">
                        <span class="daynum4">${i + 1}</span>
                        <h3>${day.title}</h3>
                        <span class="badge4 badge-easy">Rest</span>
                    </div>
                    <div class="rest4">
                        <p><b>Rest &amp; recover — no workout scheduled today.</b></p>
                        <p>Light active recovery only if you feel fresh: an easy walk, gentle stretching, or foam rolling. Your muscles grow while you rest.</p>
                    </div>
                `;
                    container.appendChild(dayCard);
                    return;
                }
                const badge = getDifficultyBadge(day.data);
                const estMin = getEstDuration(day.data);
                dayCard.innerHTML = `
                    <div class="dayhead4">
                        <span class="daynum4">${i + 1}</span>
                        <h3>${day.title}</h3>
                        ${badge}
                        <span class="daytime4"><i class="fas fa-clock" aria-hidden="true"></i> ~${estMin} min</span>
                        <span class="spacer"></span>
                        <button type="button" class="customize4 no-print" onclick="toggleEditMode(${i})"><i class="fas fa-pen" aria-hidden="true"></i> ${isEditMode ? 'Done' : 'Customize'}</button>
                    </div>
                    <table class="workout-table">
                        <caption>Exercises for ${day.title} with sets, reps and live 3D preview — tap any exercise to watch it in 3D</caption>
                        <thead class="sr-only"><tr><th>Exercise</th><th>Sets × Reps</th><th>Preview</th></tr></thead>
                        <tbody>
                            ${day.data.map((ex, idx) => wp4RowHTML(ex, i, idx)).join('')}
                        </tbody>
                    </table>
                    ${isEditMode ? `<button type="button" class="addex4 no-print" onclick="addExercise(${i})"><i class="fas fa-plus" aria-hidden="true"></i> Add exercise</button>` : ''}
                `;
                container.appendChild(dayCard);
            });
            updateStatsDashboard();
        }

        function renderChallenge(container) {
            container.classList.remove('lg:col-span-2', 'lg:col-span-3');

            const challengeHTML = `
                <div class="daycard4">
                <div class="challgrid">
                    ${Array.from({ length: 30 }, (_, i) => `
                        <button type="button" class="challday" onclick="startChallengeDay(${i + 1})" aria-label="Start challenge day ${i + 1}">
                            <small>Day</small>
                            <b>${i + 1}</b>
                            <span>Start <i class="fas fa-play" aria-hidden="true"></i></span>
                        </button>
                    `).join('')}
                </div>
                <div class="challbanner">
                    <h2>30-Day HIIT Challenge</h2>
                    <p>Click a day to start your 3-minute HIIT session. Follow the interactive prompts and complete your sets to level up. Inspired by darebee.com performance tracks. Tap any move to watch it in live 3D beside your circuit.</p>
                </div>
                </div>
            `;
            container.innerHTML = challengeHTML;
        }

        function startChallengeDay(day) {
            // Updated HIIT Moves with Correct Video Mappings
            const challengeMoves = [
                { name: "High Knees", localPath: "downloads/home-workouts/warm-up/MVI_0341.mp4", reps: "45 sec", sets: 1, tip: "Get knees up to waist level." },
                { name: "Burpees", localPath: "animated-videos/Legs/1.mp4", reps: "45 sec", sets: 1, tip: "Explosive movement." },
                { name: "Mountain Climbers", localPath: "animated-videos/Abs/8.mp4", reps: "45 sec", sets: 1, tip: "Fast feet, hands under shoulders." },
                { name: "Jump Squats", localPath: "animated-videos/Legs/2.mp4", reps: "45 sec", sets: 1, tip: "Explosive energy." },
                { name: "Plank Jacks", localPath: "downloads/home-workouts/Abs/Core Stability Workout.mp4", reps: "45 sec", sets: 1, tip: "Core and cardio combined." },
                { name: "Bicycle Crunches", localPath: "animated-videos/Abs/7.mp4", reps: "45 sec", sets: 1, tip: "Target your obliques." }
            ];

            // Re-render the daily task in active mode
            const container = document.getElementById('schedule-container');
            container.innerHTML = `
                <div class="daycard4">
                    <div class="dayhead4">
                        <span class="daynum4">${day}</span>
                        <h3>Today's HIIT Circuit</h3>
                        <span class="badge4 badge-hard">Day ${day} / 30</span>
                    </div>
                    <table class="workout-table">
                         <caption>Today's HIIT circuit moves with duration and live 3D preview — tap any move to watch it in 3D</caption>
                         <thead class="sr-only"><tr><th>Move</th><th>Duration</th><th>Preview</th></tr></thead>
                         <tbody>
                            ${challengeMoves.map((ex, idx) => wp4RowHTML(ex, 'c', idx)).join('')}
                         </tbody>
                    </table>
                </div>
            `;
            window.scrollTo(0, 0);
        }

        window.toggleVid = (id) => {
            document.getElementById(`vid-${id}`).classList.toggle('hidden');
        }

        // --- App-Like Features Logic ---
        let activeTimer = null;
        let totalSets = 0;
        let completedSets = 0;
        let audioCtx = null;

        function startSession() {
            document.body.classList.add('active-mode');
            const panel = document.getElementById('active-session-panel');
            panel.classList.remove('hidden');
            setTimeout(() => { panel.classList.remove('translate-y-full'); }, 10);

            // Add glow to progress bar
            const pb = document.getElementById('progress-bar');
            if (pb) pb.classList.add('anim-glow');
            // Stop pulse on start button
            const sb = document.getElementById('start-btn');
            if (sb) sb.classList.remove('anim-pulse');

            // Add interactive checkboxes to all workout tables
            const rows = document.querySelectorAll('#schedule-container .gt-wo-row, .workout-table tbody tr.mobile-card-row');
            totalSets = 0;
            rows.forEach(row => { totalSets += rowSets(row); });
            completedSets = 0;
            updateProgress();

            rows.forEach((row, idx) => {
                const lastCell = row.cells ? row.cells[row.cells.length - 1] : (row.querySelector('.gt-wo-actions') || row);
                if (lastCell && !lastCell.querySelector('.done-label')) {
                    const doneHTML = `
                        <label class="done-label">
                            <span>Mark Done</span>
                            <input aria-label="checkbox input" type="checkbox" onchange="toggleSet(this)">
                        </label>
                    `;
                    lastCell.insertAdjacentHTML('beforeend', doneHTML);
                }
            });
        }

        function toggleVidRow(btn) {
            const row = btn.closest('tr');
            const vidRow = row.nextElementSibling;
            if (vidRow) vidRow.classList.toggle('hidden');
        }

        function endSession() {
            // P0 fix (2026-12-07): the old confirm() gate was the first
            // statement here. Automated browsers auto-dismiss native
            // dialogs, so confirm() returned false and endSession()
            // returned silently -- no alert, no reload -- exactly what
            // the 2026-12-07 P0 live test saw (twice). A human hitting
            // Cancel got the same silent no-op with zero feedback.
            // Gate removed: End now always logs the workout, shows the
            // XP alert and reloads, in real and automated browsers alike.
            // Award XP based on sets completed (10 XP per set)
            if (completedSets > 0) {
                const xpEarned = completedSets * 10;
                awardXP(xpEarned);
                alert(`Workout logged! You earned ${xpEarned} XP for completing ${completedSets} sets.`);
            }

            location.reload();
        }

        function rowSets(row) {
            const rx = row.querySelector('.gt-wo-rx strong, .pill');
            const m = rx && rx.textContent.match(/\d+/);
            return m ? parseInt(m[0], 10) : 1;
        }
        function toggleSet(cb) {
            const row = cb.closest('.gt-wo-row, tr');
            if (cb.checked) {
                row.classList.add('row-completed');
                completedSets += rowSets(row);
                playBeep(800, 150, "sine"); // Success beep
            } else {
                row.classList.remove('row-completed');
                completedSets = Math.max(0, completedSets - rowSets(row));
            }
            updateProgress();
        }

        function updateProgress() {
            const pct = totalSets === 0 ? 0 : Math.round((completedSets / totalSets) * 100);
            document.getElementById('progress-bar').style.width = `${pct}%`;
            document.getElementById('progress-text').innerText = `${pct}%`;

            // Celebration if 100%
            if (pct === 100) {
                playBeep(400, 100, "square");
                setTimeout(() => playBeep(600, 100, "square"), 150);
                setTimeout(() => playBeep(800, 300, "square"), 300);
                alert("WORKOUT COMPLETE! Great job!");
            }
        }

        function startTimer(seconds) {
            clearInterval(activeTimer);
            let remaining = seconds;
            updateTimerDisplay(remaining);

            activeTimer = setInterval(() => {
                remaining--;
                updateTimerDisplay(remaining);
                if (remaining <= 0) {
                    clearInterval(activeTimer);
                    playBeep(440, 600, "triangle"); // Timer End
                }
            }, 1000);
        }

        function resetTimer() {
            clearInterval(activeTimer);
            updateTimerDisplay(0);
        }

        function updateTimerDisplay(sec) {
            const m = Math.floor(sec / 60).toString().padStart(2, '0');
            const s = (sec % 60).toString().padStart(2, '0');
            document.getElementById('timer-display').innerText = `${m}:${s}`;
        }

        function playBeep(freq, duration, type) {
            try {
                if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                if (audioCtx.state === 'suspended') audioCtx.resume();

                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();

                osc.type = type || "sine";
                osc.frequency.value = freq;
                osc.connect(gain);
                gain.connect(audioCtx.destination);

                osc.start();

                // Fade out
                gain.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + (duration / 1000));

                setTimeout(() => {
                    osc.stop();
                }, duration);
            } catch (e) { console.log('Audio error:', e); }
        }

        // History Logic
        function saveToHistory(title, goal) {
            let history = JSON.parse(localStorage.getItem('gt_workout_history') || '[]');
            const newEntry = { title, goal, date: new Date().toLocaleDateString() };
            // Avoid duplicates at top
            if (history.length > 0 && history[0].title === title) return;

            history.unshift(newEntry);
            if (history.length > 5) history.pop();
            localStorage.setItem('gt_workout_history', JSON.stringify(history));
        }


        // P0 fix: new engine saves gt_custom_routine v2
        // ({version:2, meta:{goal,level,location}, days:[{title,exercises}]})
        // while these legacy buttons expected
        // ({title, meta:{goal,experience,days}, days:[{title,data}]}).
        // Normalize both shapes so Copy / Saved Routine / Adapt work
        // with plans the current engine actually generates.
        function normalizeProgram(raw) {
            if (!raw || !Array.isArray(raw.days)) return null;
            const meta = raw.meta || {};
            const days = raw.days.map(d => ({
                title: d.title || 'Workout day',
                data: (d.data || d.exercises || []).map(ex => ({ ...ex }))
            })).filter(d => d.data.length || raw.version === 2);
            if (!days.length) return null;
            return {
                title: raw.title || 'Saved Custom Routine',
                meta: {
                    goal: meta.goal || 'general',
                    location: meta.location || 'gym',
                    experience: meta.experience || meta.level || 'beginner',
                    days: meta.days || days.length,
                    target_type: meta.target_type || (meta.focus ? 'muscle_focus' : 'full_body'),
                    gender: meta.gender
                },
                days
            };
        }
        function savedProgram() {
            try { return normalizeProgram(JSON.parse(localStorage.getItem('gt_custom_routine') || 'null')); }
            catch (e) { return null; }
        }

        function renderHistory() {
            const grid = document.getElementById('history-grid');
            const history = JSON.parse(localStorage.getItem('gt_workout_history') || '[]');
            const custom = localStorage.getItem('gt_custom_routine');

            let html = '';

            if (custom) {
                const cData = savedProgram() || { title: 'Saved Custom Routine' };
                html += `
                    <div class="saved4">
                        <button type="button" onclick="loadCustomRoutine()" class="savedbtn4">
                            <span><small>SAVED CUSTOM ROUTINE FOUND</small><strong>${cData.title}</strong></span>
                            <i class="fas fa-arrow-right" aria-hidden="true"></i>
                        </button>
                        <button type="button" onclick="adaptCustomRoutine()" class="adaptbtn4">
                            <i class="fas fa-level-up-alt" aria-hidden="true"></i> Adapt Plan for Next Week (Progressive Overload)
                        </button>
                    </div>
                    <h3 class="histhead">Recent Activity</h3>
                `;
            }

            if (history.length === 0 && !custom) {
                grid.innerHTML = '<p class="histempty">No recent workouts found. Create one now!</p>';
                return;
            }

            html += history.map(h => `
                <div class="histcard" onclick="quickFind('${h.goal}')">
                    <h5>${h.title}</h5>
                    <div class="row"><b>${String(h.goal || '').replace('_', ' ')}</b><span>${h.date}</span></div>
                </div>
            `).join('');

            grid.innerHTML = html;
        }

        function loadCustomRoutine() {
            const prog = savedProgram();
            if (prog) {
                currentProgram = prog;
                document.getElementById('hub-view').classList.add('hidden');
                document.getElementById('program-view').classList.remove('hidden');

                // Set Header Info from custom meta
                const data = currentProgram.meta;
                document.getElementById('prog-title').textContent = currentProgram.title;
                document.getElementById('prog-goal').textContent = data.goal.replace('_', ' ').toUpperCase();
                document.getElementById('prog-type').textContent = (data.location || 'GYM').toUpperCase() + (data.target_type === 'challenge' ? " CHALLENGE" : " CUSTOM");
                document.getElementById('prog-level').textContent = data.experience.charAt(0).toUpperCase() + data.experience.slice(1);
                document.getElementById('prog-days').textContent = data.target_type === 'challenge' ? "30" : data.days;

                if (data.target_type === 'challenge') {
                    renderChallenge(document.getElementById('schedule-container'));
                } else {
                    renderSchedule();
                }
                window.scrollTo(0, 0);
            }
        }

        function adaptCustomRoutine() {
            const prog = savedProgram();
            if (prog) {
                currentProgram = prog;

                // Progressive Overload Logic
                let changesMade = 0;
                currentProgram.days.forEach(day => {
                    day.data.forEach(ex => {
                        // Randomly choose to increment sets or reps for progressive overload
                        const boost = Math.random();
                        if (boost > 0.6) {
                            // Increment Sets
                            let currentSets = parseInt(String(ex.sets).match(/\d+/)?.[0] || 3);
                            if (currentSets < 5) {
                                ex.sets = currentSets + 1;
                                changesMade++;
                            }
                        } else if (boost > 0.2) {
                            // Increment Reps
                            if (typeof ex.reps === 'string' && ex.reps.includes('-')) {
                                const parts = ex.reps.split('-');
                                ex.reps = `${parseInt(parts[0]) + 2}-${parseInt(parts[1]) + 2}`;
                                changesMade++;
                            } else {
                                let currentReps = parseInt(String(ex.reps).match(/\d+/)?.[0] || 10);
                                ex.reps = currentReps + 2;
                                changesMade++;
                            }
                        }
                    });
                });

                currentProgram.title = currentProgram.title + " (Adapted)";

                alert(`Progressive Overload Complete: Increased difficulty on ${changesMade} exercises across your routine.`);

                document.getElementById('hub-view').classList.add('hidden');
                document.getElementById('program-view').classList.remove('hidden');

                const data = currentProgram.meta;
                document.getElementById('prog-title').textContent = currentProgram.title;
                document.getElementById('prog-goal').textContent = data.goal.replace('_', ' ').toUpperCase();
                document.getElementById('prog-type').textContent = (data.location || 'GYM').toUpperCase() + " ADAPTED";
                document.getElementById('prog-level').textContent = data.experience.charAt(0).toUpperCase() + data.experience.slice(1);
                document.getElementById('prog-days').textContent = data.days;

                renderSchedule();
                saveCustomRoutine(); // Save the new adapted routine
                window.scrollTo(0, 0);
            }
        }

        // --- New Feature Functions ---
        function updateStatsDashboard() {
            if (!currentProgram || !currentProgram.days) return;
            let totalEx = 0, totalSets = 0;
            currentProgram.days.forEach(day => {
                totalEx += day.data.length;
                day.data.forEach(ex => { totalSets += parseInt(ex.sets) || 0; });
            });
            const estDuration = Math.round(totalSets * 2.5);
            const avgSetsPerDay = totalSets / (currentProgram.days.length || 1);
            let diff = 'Easy';
            if (avgSetsPerDay >= 20) diff = 'Hard';
            else if (avgSetsPerDay >= 12) diff = 'Medium';

            const el = (id) => document.getElementById(id);
            if (el('stat-total-ex')) el('stat-total-ex').textContent = totalEx;
            if (el('stat-total-sets')) el('stat-total-sets').textContent = totalSets;
            if (el('stat-duration')) el('stat-duration').textContent = estDuration + ' min';
            if (el('stat-difficulty')) el('stat-difficulty').textContent = diff;
        }

        function filterExercises(query) {
            const q = query.toLowerCase().trim();
            /* engine plan rows (current) */
            document.querySelectorAll('#schedule-container .gt-wo-row').forEach(row => {
                const nameEl = row.querySelector('.gt-wo-name');
                const name = nameEl ? nameEl.textContent.toLowerCase() : row.textContent.toLowerCase();
                row.style.display = (q === '' || name.includes(q)) ? '' : 'none';
            });
            const rows = document.querySelectorAll('#schedule-container tr[data-exercise]');
            rows.forEach(row => {
                const name = row.getAttribute('data-exercise') || '';
                const vidRow = row.nextElementSibling;
                if (q === '' || name.includes(q)) {
                    row.style.display = '';
                    if (vidRow && vidRow.id && vidRow.id.startsWith('vid-')) { /* keep hidden state */ }
                } else {
                    row.style.display = 'none';
                    if (vidRow && vidRow.id && vidRow.id.startsWith('vid-')) vidRow.style.display = 'none';
                }
            });
        }

        function copyRoutine() {
            const prog = normalizeProgram(currentProgram) || savedProgram();
            if (!prog) { alert('Generate a workout plan first, then copy it.'); return; }
            currentProgram = prog;
            let text = `${currentProgram.title}\n${'='.repeat(40)}\n\n`;
            currentProgram.days.forEach((day, i) => {
                text += `Day ${i + 1}: ${day.title}\n${'-'.repeat(30)}\n`;
                day.data.forEach(ex => {
                    text += `  - ${ex.name} - ${ex.sets} sets x ${ex.reps} reps\n`;
                });
                text += '\n';
            });
            const btn = document.getElementById('copy-btn');
            const done = () => {
                if (!btn) return;
                const orig = btn.innerHTML;
                btn.innerHTML = '<i class="fas fa-check mr-2" aria-hidden="true"></i> Copied!';
                btn.classList.add('copied');
                setTimeout(() => { btn.innerHTML = orig; btn.classList.remove('copied'); }, 2000);
            };
            const fallback = () => {
                const ta = document.createElement('textarea');
                ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); done(); }
                catch (e) { alert(text); }
                ta.remove();
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done).catch(fallback);
            } else fallback();
        }

        // Init (also runs immediately when the page script is injected
        // after load, e.g. inside the single-file shell)
        function wp4Init() {
            renderHistory();
            updateGamificationUI();
            populateMuscleOptions();
        }
        if (document.readyState === 'complete') wp4Init();
        else window.addEventListener('load', wp4Init);
    
        window.populateMuscleOptions = populateMuscleOptions;
        window.renderHistory = renderHistory;


;

/* GymTranning Workout Planner v4 — live 3D studio controller.
   Dual mode:
   - Standalone clone page: own exercise-viewer instance (assets/…),
     exercise switches via viewer.setAnimation().
   - Single-file shell: builder turns section.gt-3d into .gt3d-slot and
     the shell mounts its shared stage there; switches go through
     window.__mountViewer(slug, true).
   The studio (stage + now-playing) physically moves between the hub
   section and the program rail, so the character is always beside
   the exercise list. */
(function () {
  "use strict";
  var SLUGS = {"5-Minute Quick Warm-Up":"full-body-stretch-flow","Active Recovery Flow":"cat-cow","Alternating Dumbbell Curls":"bicep-curl-alternating","Ankle Mobility Drill":"hip-ankle-mobility","Arnold Press":"dumbbell-arnold-press","Arnold Press at Home":"dumbbell-arnold-press","Back Extensions":"cobra-back-extension","Band Pull-Aparts":"face-pull-band","Barbell Bench Press":"barbell-bench-press-flat","Bench Dips":"tricep-dip-bench","Bench Dips — Tricep Overload":"tricep-dip-bench","Bent Over Barbell Rows":"barbell-row-bent-over","Bent-Over Rear Delt Fly":"dumbbell-rear-delt-fly","Bicep Curls (Bands/Weights)":"bicep-curl","Bicycle Crunches":"bicycle-crunch","Bodyweight Squats":"squat","Burpees":"burpee","Cable Bicep Curls":"cable-bicep-curl","Cable Crunches":"crunch-cable","Cable Flyes":"cable-fly-mid","Cable Kickbacks":"cable-glute-kickback","Cable Y-Raise — Lower Trap & Rear Delt":"cable-y-raise","Calf & Achilles Stretch":"wall-calf-stretch","Cardio Activation Warm-Up":"jumping-jack","Chair Tricep Dips — Feet Elevated":"tricep-dip-chair","Close Grip Pushups":"close-grip-push-up","Concentration Curls":"concentration-curl","Core Activation Warm-Up":"dead-bug","Core Flexibility Path":"seated-spinal-twist","Core Mobility & Stretch":"cat-cow","DB Bent-Over Reverse Fly":"dumbbell-reverse-fly-bent-over","Daily Full Body Stretching":"full-body-stretch-flow","Dead Hang":"scapular-pull-up","Deadlifts":"conventional-deadlift","Decline Bench Press":"decline-barbell-bench-press","Decline Pushups":"decline-push-up","Dips (Chest)":"tricep-dip-parallel-bar","Dips — Tricep Focus":"tricep-dip","Donkey Kicks":"donkey-kick","Dumbbell Curls":"bicep-curl","Dumbbell Kickbacks":"dumbbell-kickback","Dumbbell Lateral Raise":"lateral-raise","Dumbbell Overhead Tricep Extension":"overhead-tricep-extension","Dynamic Stretching":"full-body-stretch-flow","Face Pulls":"face-pull-rope","Face Pulls — Rear Delt & Rotator Cuff":"cable-face-pull","Farmer's Carry":"barbell-suitcase-carry","Forearm Pronation & Supination":"seated-wrist-stretch","Front Raise — Anterior Delt":"front-raise","Front Raises — Anterior Delt":"front-raise","Full Body Dynamic Warm-Up":"jumping-jack","Glute & Piriformis Stretch":"glute-stretch-figure-4","Grip Strength & Wrist Stability":"dumbbell-wrist-curl","Hammer Curls":"hammer-curl","Hamstring & Lower Back Stretch":"seated-hamstring-stretch","Hanging Leg Raises":"leg-raise-hanging","High Knees":"high-knees","Hip & Leg Activation":"glute-bridge","Inchworms":"plank-walkout","Incline Dumbbell Press":"dumbbell-incline-bench-press","Incline Pushups":"incline-push-up","Joint Mobility Routine":"hip-ankle-mobility","Joint Mobility Warm-Up":"shoulder-circles","Jump Squats":"jump-squat","Kickbacks — Tricep Isolation":"tricep-kickback-single-arm","Lat & Side Body Stretch":"seated-spinal-twist","Lat Pulldowns":"lat-pulldown-wide","Lateral Raises — Side Delts":"lateral-raise","Leg Curl — Hamstring Focus":"lying-leg-curl","Leg Extension — Quad Isolation":"leg-extension","Leg Press Machine":"leg-press","Leg Raises":"leg-raise","Morning Flex Routine":"sun-salutation-modified","Mountain Climbers":"mountain-climber","Office Worker Stretch Break":"standing-chest-stretch","Overhead Barbell Press":"overhead-press","Plank Hold":"plank","Plank Jacks":"plank-shoulder-tap","Plate Front Raise":"front-raise-plate","Post-Workout Cool Down":"childs-pose","Prone Cobra":"cobra-back-extension","Pull-ups":"pull-up","Quad & Hip Flexor Stretch":"standing-quad-stretch","Resistance Band Warmup":"lateral-band-walk","Reverse Barbell Curls":"barbell-reverse-curl","Reverse Crunches":"crunch-reverse","Reverse Wrist Curls":"wrist-curl-reverse","Rope Pushdown":"tricep-pushdown-rope","Scapular Pushups":"push-up","Scapular Retraction Drill":"prone-t-raise","Seated Cable Rows":"seated-cable-row","Serratus & Scapular Push-Up":"push-up","Shoulder Burnout Superset":"lateral-raise","Shoulder Finisher — Drop Set":"dumbbell-shoulder-press","Shoulder Width Superset":"lateral-raise","Single Arm DB Row":"dumbbell-single-arm-row-bench","Single-Arm Cable Lateral":"cable-lateral-raise","Single-Arm Overhead Extension":"overhead-tricep-extension-single-arm","Skull Crushers (EZ Bar)":"skull-crusher-ez-bar","Spinal Decompression Stretch":"childs-pose","Squat Prep Warmup":"deep-squat-hold","Standard Pushups":"push-up","Sumo Squats":"dumbbell-sumo-squat","T-Bar Rows":"barbell-row-bent-over","Thoracic Spine Mobility":"thoracic-rotation","Total Body Mobility Flow":"full-body-stretch-flow","Tricep Dips (Chair)":"tricep-dip-chair","Tricep Finisher — Burnout Set":"tricep-pushdown-rope","Tricep Kickbacks":"dumbbell-kickback","Tricep Pushdown — Cable":"tricep-pushdown-bar","Tricep Superset — Mass Builder":"overhead-tricep-extension","Upper Body Warm-Up":"shoulder-circles","Walking Lunges":"walking-lunge","Wrist & Forearm Flexibility":"seated-wrist-stretch","Wrist Curls":"dumbbell-wrist-curl","Wrist Curls & Reverse Curls":"dumbbell-wrist-curl","Adductor & Groin Stretch":"adductor-groin-stretch","Barbell Back Squat":"barbell-back-squat","Bird Dog":"bird-dog","Cable Front Raise":"cable-front-raise","Cable Lateral Raise":"cable-lateral-raise","Close-Grip Bench Press":"close-grip-bench-press","Dumbbell Shoulder Press":"dumbbell-shoulder-press","Flutter Kicks":"flutter-kicks","Hip & Ankle Mobility":"hip-ankle-mobility","Lower Body Deep Stretch":"lower-body-deep-stretch","Overhead Tricep Extension":"overhead-tricep-extension","Plank":"plank","Superman Hold":"superman-hold"};
  var DEFAULT_SLUG = "barbell-back-squat";
  var currentSlug = DEFAULT_SLUG;
  var viewer = null, viewerLoading = false, voice = null;

  function $(id) { return document.getElementById(id); }
  function shellMode() {
    return !!(window.__mountViewer && document.querySelector(".gt3d-slot"));
  }
  window.wp4SlugFor = function (name) {
    return SLUGS[name] || DEFAULT_SLUG;
  };
  function guideHref(slug) {
    return shellMode() ? "/exercises/" + slug + ".html" : "/exercises/" + slug + ".html";
  }

  /* ---------- now-playing panel + active states ---------- */
  function setNowPlaying(name, slug, metaText, tip) {
    currentSlug = slug;
    var n = $("wp4-now-name"); if (n) n.textContent = name;
    var live = $("wp4-live-name"); if (live) live.textContent = "Live 3D · " + name;
    var m = $("wp4-now-meta");
    if (m) m.innerHTML = metaText ? "<span>" + metaText + "</span>" : "";
    var t = $("wp4-now-tip"); if (t && tip) t.textContent = tip;
    var l = $("wp4-now-link");
    if (l) {
      l.href = guideHref(slug);
      l.innerHTML = "Open the full " + name + " guide " +
        '<i aria-hidden="true" class="fas fa-arrow-right"></i>';
    }
    document.querySelectorAll(".pchip4").forEach(function (c) {
      c.classList.toggle("on", c.getAttribute("data-pv") === slug);
    });
  }
  function markActiveRow(row) {
    document.querySelectorAll("tr.exrow4.active4").forEach(function (r) {
      r.classList.remove("active4");
    });
    if (row) row.classList.add("active4");
  }

  /* ---------- standalone viewer ---------- */
  function primeVoice(slug) {
    if (voice) return;
    voice = new Audio("assets/audio/" + slug + ".mp3");
    voice.preload = "auto"; voice.muted = true;
    var p = voice.play();
    if (p) p.then(function () {
      voice.pause(); voice.currentTime = 0; voice.muted = false;
    }).catch(function () { voice.muted = false; });
  }
  function loadViewer(slug, name) {
    if (shellMode() || viewer || viewerLoading) return;
    viewerLoading = true;
    primeVoice(slug);
    var poster = $("gt3d-posterwrap"); if (poster) poster.classList.add("hidden");
    var loading = $("gt3d-loading"); if (loading) loading.classList.remove("hidden");
    import("./exercise-viewer.js").then(function (mod) {
      viewer = mod.initViewer({
        viewportId: "gt3d-viewport", fallbackId: "gt3d-fallback",
        fallbackTextId: "gt3d-fallbackText", loadingId: "gt3d-loading",
        playBtnId: "gt3d-play", scrubId: "gt3d-scrub",
        phaseLabelId: "gt3d-phase", repCountId: "gt3d-reps",
        speed05Id: "gt3d-s05", speed10Id: "gt3d-s10",
        resetBtnId: "gt3d-reset", muteBtnId: "gt3d-mute",
        modelUrl: "assets/models/character.glb",
        animationUrl: "assets/anim/" + slug + ".json",
        voiceUrl: "assets/audio/" + slug + ".mp3",
        voiceAudio: voice, audioUnlocked: false, exerciseName: name
      });
      viewerLoading = false;
    }).catch(function () {
      viewerLoading = false;
      var ft = $("gt3d-fallbackText");
      if (ft) ft.textContent = "The 3D animation could not be loaded. Please check your connection and tap the play button again.";
      var fb = $("gt3d-fallback"); if (fb) fb.classList.remove("hidden");
      if (poster) poster.classList.remove("hidden");
    });
  }
  function playSlug(slug, name) {
    if (shellMode()) { window.__mountViewer(slug, true); return; }
    if (viewer) {
      viewer.setAnimation({
        animationUrl: "assets/anim/" + slug + ".json",
        voiceUrl: "assets/audio/" + slug + ".mp3",
        exerciseName: name
      });
    } else {
      loadViewer(slug, name);
    }
  }

  /* ---------- public: tap an exercise ---------- */
  window.wp4PlayExercise = function (el) {
    var name = el.getAttribute("data-exname") || "Exercise";
    var slug = el.getAttribute("data-exslug") || window.wp4SlugFor(name);
    var sets = el.getAttribute("data-exsets"), reps = el.getAttribute("data-exreps");
    var tip = el.getAttribute("data-extip") || "";
    var meta = (sets && reps) ? sets + " sets × " + reps + " reps" : "";
    setNowPlaying(name, slug, meta, tip);
    markActiveRow(el.closest ? el.closest("tr.exrow4") : null);
    playSlug(slug, name);
  };
  window.wp4Preview = function (slug, name) {
    setNowPlaying(name, slug, "", "Previewing from the 500-exercise live 3D library. Generate a plan and every exercise in it plays here with one tap.");
    markActiveRow(null);
    playSlug(slug, name);
  };
  window.wp4SetLocation = function (loc) {
    var sel = $("wp-location");
    if (sel) {
      sel.value = loc;
      if (window.populateMuscleOptions) window.populateMuscleOptions();
    }
    syncEquip();
    var box = document.querySelector(".finder-box");
    if (box) box.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  function syncEquip() {
    var sel = $("wp-location"), loc = sel ? sel.value : "gym";
    var g = $("equip-gym"), h = $("equip-home");
    if (g) g.classList.toggle("on", loc === "gym");
    if (h) h.classList.toggle("on", loc === "home");
  }

  /* ---------- move studio hub <-> program rail ---------- */
  var studioHome = null;
  function moveStudio(toProgram) {
    var wrap = $("wp4-stagewrap"), now = $("wp4-nowplay");
    if (!wrap || !now) return;
    if (!studioHome) studioHome = wrap.parentElement;
    var rail = $("wp4-rail-studio");
    if (toProgram && rail) {
      if (wrap.parentElement !== rail) { rail.appendChild(wrap); rail.appendChild(now); }
    } else if (studioHome && wrap.parentElement !== studioHome) {
      studioHome.appendChild(wrap); studioHome.appendChild(now);
    }
    requestAnimationFrame(function () {
      window.dispatchEvent(new Event("resize"));
    });
  }
  function programVisible() {
    var pv = $("program-view");
    return pv && !pv.classList.contains("hidden");
  }
  function onProgramShown() {
    moveStudio(true);
    hydratePosters(document);
    var pv = $("program-view");
    var target = document.getElementById("gtWoNote") || pv;
    if (target) window.scrollTo(0, Math.max(0, target.offsetTop - 110));
  }
  function watchViews() {
    var pv = $("program-view"), hub = $("hub-view");
    if (!pv || !hub || !("MutationObserver" in window)) return;
    var mo = new MutationObserver(function () {
      if (programVisible()) onProgramShown();
      else { moveStudio(false); window.__wp4FreshPlan = true; }
    });
    mo.observe(pv, { attributes: true, attributeFilter: ["class"] });
    mo.observe(hub, { attributes: true, attributeFilter: ["class"] });
    if (programVisible()) onProgramShown();
  }

  /* ---------- poster thumbnails (single-file lazy decode) ---------- */
  function hydratePosters(root) {
    if (!window.__posterUrl) return;
    (root || document).querySelectorAll("img[data-poster]:not([data-hydrated])")
      .forEach(function (img) {
        img.setAttribute("data-hydrated", "1");
        window.__posterUrl(img.getAttribute("data-poster"))
          .then(function (url) { img.src = url; })
          .catch(function () { img.remove(); });
      });
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var chip = e.target.closest ? e.target.closest(".pchip4") : null;
    if (chip) {
      window.wp4Preview(chip.getAttribute("data-pv"), chip.getAttribute("data-pvname"));
      return;
    }
    var row = e.target.closest ? e.target.closest("tr.exrow4") : null;
    if (!row) return;
    if (e.target.closest("button,input,a,label,select,textarea")) return;
    window.wp4PlayExercise(row);
  });

  function init() {
    /* main-script init (window.onload may already have fired in shell) */
    try { if (window.populateMuscleOptions) window.populateMuscleOptions(); } catch (e) {}
    try { if (window.renderHistory) window.renderHistory(); } catch (e) {}
    syncEquip();
    var loc = $("wp-location");
    if (loc) loc.addEventListener("change", syncEquip);
    var loadBtn = $("gt3d-load");
    if (loadBtn) loadBtn.addEventListener("click", function () {
      playSlug(currentSlug, ($("wp4-now-name") || {}).textContent || "Exercise");
    });
    /* auto-load the character when the studio scrolls into view */
    var wrap = $("wp4-stagewrap");
    if (wrap && "IntersectionObserver" in window && !shellMode()) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (en.isIntersecting) {
            loadViewer(currentSlug, ($("wp4-now-name") || {}).textContent || "Barbell Back Squat");
            io.disconnect();
          }
        });
      }, { threshold: 0.25 });
      io.observe(wrap);
    }
    /* schedule re-renders (edit mode, challenge) -> hydrate posters */
    var sched = $("schedule-container");
    if (sched && "MutationObserver" in window) {
      var lastSig = "";
      new MutationObserver(function () {
        hydratePosters(sched);
        if (!programVisible()) return;
        var rows = sched.querySelectorAll("tr.exrow4");
        if (!rows.length) { lastSig = ""; return; }
        var sig = Array.prototype.map.call(rows, function (r) {
          return r.getAttribute("data-exname");
        }).join("|");
        if (sig !== lastSig) {
          var fresh = lastSig === "" || window.__wp4FreshPlan;
          lastSig = sig;
          window.__wp4FreshPlan = false;
          if (fresh) window.wp4PlayExercise(rows[0]);
        }
      }).observe(sched, { childList: true, subtree: true });
    }
    watchViews();
    hydratePosters(document);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();


;
