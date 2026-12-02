import { Router } from "express";

import bcrypt from "bcrypt";

import { randomUUID } from "node:crypto";

import { z } from "zod";
 
import { UserModel } from

  "../models/user.model.js";
 
export const setupRouter = Router();
 
const completeSetupSchema = z

  .object({

    fullName: z

      .string()

      .trim()

      .min(2)

      .max(100)

      .optional(),
 
    full_name: z

      .string()

      .trim()

      .min(2)

      .max(100)

      .optional(),
 
    email: z

      .string()

      .trim()

      .email()

      .transform((value) =>

        value.toLowerCase(),

      ),
 
    password: z

      .string()

      .min(8)

      .max(128),
 
    confirm_password: z

      .string()

      .optional(),

  })

  .refine(

    (value) =>

      Boolean(

        value.fullName ??

        value.full_name,

      ),

    {

      message:

        "Full name is required.",

      path: ["fullName"],

    },

  )

  .transform((value) => ({

    ...value,
 
    fullName:

      (

        value.fullName ??

        value.full_name ??

        ""

      ).trim(),

  }));
 
setupRouter.get(

  "/status",

  async (_request, response, next) => {

    try {

      const superadminExists =

        await UserModel.exists({

          role: "SUPERADMIN",

          status: "ACTIVE",

        });
 
      response.json({

        setupRequired:

          !superadminExists,
 
        completed:

          Boolean(superadminExists),

      });

    } catch (error) {

      next(error);

    }

  },

);
 
setupRouter.post(

  ["/complete", "/superadmin"],

  async (request, response, next) => {

    try {

      const existingSuperadmin =

        await UserModel.exists({

          role: "SUPERADMIN",

        });
 
      if (existingSuperadmin) {

        response.status(409).json({

          detail:

            "Initial setup is already complete.",

        });

        return;

      }
 
      const payload =

        completeSetupSchema.parse(

          request.body,

        );
 
      const emailExists =

        await UserModel.exists({

          email: payload.email,

        });
 
      if (emailExists) {

        response.status(409).json({

          detail:

            "An account with this email already exists.",

        });

        return;

      }
 
      const passwordHash =

        await bcrypt.hash(

          payload.password,

          12,

        );
 
      const user = await UserModel.create({

        userId: randomUUID(),

        fullName: payload.fullName,

        email: payload.email,

        passwordHash,

        role: "SUPERADMIN",

        status: "ACTIVE",

        mustChangePassword: false,

        passwordChangedAt: new Date(),

      });
 
      request.session.userId =

        user.userId;
 
      request.session.role =

        "SUPERADMIN";
 
      request.session.email =

        user.email;
 
      response.status(201).json({

        message:

          "Superadmin setup completed.",
 
        user: {

          userId: user.userId,

          fullName: user.fullName,

          email: user.email,

          role: user.role,

          mustChangePassword:

            user.mustChangePassword,

        },

      });

    } catch (error) {

      next(error);

    }

  },

);

 