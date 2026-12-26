"""Memory-mapped R3D-18 forward pass for constrained CPU hosts."""
import torch
from torch.nn import functional as F


class HostedR3D:
    def __init__(self, path, embeddings):
        self.weights = torch.load(path, weights_only=True, mmap=True, map_location="cpu")
        self.embeddings = embeddings

    def predict_with_cam(self, video):
        w = self.weights

        def conv(x, name, stride=1, padding=1, capture=False):
            y = F.conv3d(x, w[name + ".0.weight"], stride=stride, padding=padding)
            if capture:
                y.requires_grad_()
                activations.append(y)
            bn = name + ".1."
            return F.batch_norm(y, w[bn+"running_mean"], w[bn+"running_var"],
                                w[bn+"weight"], w[bn+"bias"], training=False)

        activations = []
        x = conv(video, "backbone.stem", (1, 2, 2), (1, 3, 3)).relu_()
        for stage in range(1, 5):
            for block in range(2):
                prefix = f"backbone.layer{stage}.{block}."
                stride = 2 if stage > 1 and block == 0 else 1
                residual = x if stride == 1 else conv(x, prefix+"downsample", stride, 0)
                x = conv(x, prefix+"conv1", stride).relu_()
                x = conv(x, prefix+"conv2", capture=(stage == 4 and block == 1))
                x = (x + residual).relu_()
                del residual
        features = x.mean((2, 3, 4))
        self.embeddings["embedding"] = features.detach().numpy()
        score = F.linear(features, w["backbone.fc.weight"], w["backbone.fc.bias"])
        activation = activations[0]
        gradient, = torch.autograd.grad(score, activation)
        with torch.no_grad():
            cam = (gradient.mean((2, 3, 4), keepdim=True) * activation).sum(1).relu()
        return score.item(), cam.squeeze().numpy()
